const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const pdf_parse = require('pdf-parse');
const axios = require('axios');
const Memory_Manager = require('./memory_manager');
const PDF_Tab_Manager = require('./pdf_tab_manager');
const PDF_Markdown_Converter = require('./pdf_markdown_converter');

let main_window;
let memory_manager;
let pdf_tab_manager;
let pdf_markdown_converter;

function create_main_window() {
  main_window = new BrowserWindow({
    width: 1400,
    height: 900,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
      enableRemoteModule: true
    },
    titleBarStyle: 'default',
    show: false
  });

  main_window.loadFile('src/renderer/index.html');
  
  main_window.once('ready-to-show', () => {
    main_window.show();
  });

  if (process.argv.includes('--dev')) {
    main_window.webContents.openDevTools();
  }
}

app.whenReady().then(() => {
  // Initialize managers
  memory_manager = new Memory_Manager();
  pdf_tab_manager = new PDF_Tab_Manager();
  pdf_markdown_converter = new PDF_Markdown_Converter();
  create_main_window();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    create_main_window();
  }
});

ipcMain.handle('select-pdf-file', async () => {
  const result = await dialog.showOpenDialog(main_window, {
    properties: ['openFile'],
    filters: [
      { name: 'PDF Files', extensions: ['pdf'] }
    ]
  });
  
  if (!result.canceled && result.filePaths.length > 0) {
    return result.filePaths[0];
  }
  return null;
});

ipcMain.handle('parse-pdf', async (event, file_path) => {
  try {
    console.log('Starting PDF parsing for:', file_path);
    
    // Check file size first
    const stats = fs.statSync(file_path);
    const file_size_mb = stats.size / (1024 * 1024);
    console.log(`PDF file size: ${file_size_mb.toFixed(2)}MB`);
    
    if (file_size_mb > 100) {
      return {
        success: false,
        error: `PDF file too large (${file_size_mb.toFixed(2)}MB). Maximum supported size is 100MB.`
      };
    }
    
    // Read file with better memory handling
    const data_buffer = fs.readFileSync(file_path);
    console.log('File read successfully, parsing PDF...');
    
    const pdf_data = await pdf_parse(data_buffer, {
      max: 1000 // Limit to first 1000 pages to prevent memory issues
    });
    
    console.log(`PDF parsed: ${pdf_data.numpages} pages, ${pdf_data.text.length} characters`);
    
    // Limit text length to prevent memory issues
    let text_content = pdf_data.text;
    if (text_content.length > 1000000) { // 1MB of text
      console.log('Text too long, truncating...');
      text_content = text_content.substring(0, 1000000) + '\n\n[Text truncated due to size limits]';
    }
    
    const paragraphs = extract_paragraphs(text_content);
    console.log(`Extracted ${paragraphs.length} paragraphs`);
    
    // Record PDF loading in memory
    memory_manager.set_current_pdf(file_path);
    
    const result_data = {
      success: true,
      text: text_content,
      paragraphs: paragraphs,
      num_pages: pdf_data.numpages,
      truncated: text_content.length !== pdf_data.text.length
    };
    
    // Create tab for this PDF
    try {
      // Ensure file_path is included in the PDF data for the tab
      result_data.path = file_path;
      const tab_data = pdf_tab_manager.create_tab(file_path, result_data);
      result_data.tab_id = tab_data.id;
      result_data.tab_name = tab_data.display_name;
      console.log(`Created tab for PDF: ${tab_data.display_name} at ${file_path}`);
    } catch (tab_error) {
      console.warn('Could not create tab:', tab_error.message);
      // Continue without tab - still return PDF data
    }
    
    return result_data;
  } catch (error) {
    console.error('PDF parsing error:', error);
    return {
      success: false,
      error: `Failed to parse PDF: ${error.message}. This might be a scanned PDF or corrupted file.`
    };
  }
});

ipcMain.handle('query-ollama', async (event, query_data) => {
  try {
    const { question, highlighted_text, paragraph_context } = query_data;
    
    const prompt = `Context paragraph: "${paragraph_context}"

Highlighted text: "${highlighted_text}"

Question: ${question}

Please provide a clear and concise answer based on the highlighted text and its context.`;

    const response = await axios.post('http://127.0.0.1:11434/api/generate', {
      model: 'deepseek-r1:1.5b',
      prompt: prompt,
      stream: false
    });

    return {
      success: true,
      response: response.data.response
    };
  } catch (error) {
    console.error('Ollama query error:', error);
    return {
      success: false,
      error: `Ollama connection failed: ${error.message}. Please ensure Ollama is running and deepseek-r1:1.5b model is installed.`
    };
  }
});

ipcMain.handle('query-ollama-stream', async (event, query_data) => {
  try {
    const { question, highlighted_text, paragraph_context } = query_data;
    
    const prompt = `Context paragraph: "${paragraph_context}"

Highlighted text: "${highlighted_text}"

Question: ${question}

Please provide a clear and concise answer based on the highlighted text and its context.`;

    const response = await axios.post('http://127.0.0.1:11434/api/generate', {
      model: 'deepseek-r1:1.5b',
      prompt: prompt,
      stream: true
    }, {
      responseType: 'stream'
    });

    return new Promise((resolve, reject) => {
      let accumulated_response = '';
      
      response.data.on('data', (chunk) => {
        const lines = chunk.toString().split('\n').filter(line => line.trim());
        
        for (const line of lines) {
          try {
            const json_data = JSON.parse(line);
            if (json_data.response) {
              accumulated_response += json_data.response;
              main_window.webContents.send('ollama-stream-chunk', json_data.response);
            }
            
            if (json_data.done) {
              // Save conversation to memory
              memory_manager.add_conversation(
                question, 
                highlighted_text, 
                paragraph_context, 
                accumulated_response
              );
              
              resolve({
                success: true,
                response: accumulated_response
              });
            }
          } catch (parse_error) {
            // Ignore parsing errors for partial chunks
          }
        }
      });

      response.data.on('error', (error) => {
        reject({
          success: false,
          error: error.message
        });
      });
    });

  } catch (error) {
    console.error('Ollama stream query error:', error);
    return {
      success: false,
      error: `Ollama connection failed: ${error.message}. Please ensure Ollama is running and deepseek-r1:1.5b model is installed.`
    };
  }
});

// Memory and conversation history handlers
ipcMain.handle('get-recent-conversations', async (event, limit = 10) => {
  return memory_manager.get_recent_conversations(limit);
});

ipcMain.handle('get-conversation-stats', async () => {
  return memory_manager.get_session_stats();
});

ipcMain.handle('get-pdf-conversations', async (event, pdf_name) => {
  return memory_manager.get_conversations_for_pdf(pdf_name);
});

ipcMain.handle('export-conversations', async () => {
  return memory_manager.export_conversations();
});

// Tab management handlers
ipcMain.handle('get-all-tabs', async () => {
  return pdf_tab_manager.get_all_tabs();
});

ipcMain.handle('get-active-tab', async () => {
  return pdf_tab_manager.get_active_tab();
});

ipcMain.handle('switch-tab', async (event, tab_id) => {
  return pdf_tab_manager.switch_to_tab(tab_id);
});

ipcMain.handle('close-tab', async (event, tab_id) => {
  return pdf_tab_manager.close_tab(tab_id);
});

ipcMain.handle('get-tabs-summary', async () => {
  return pdf_tab_manager.get_tabs_summary();
});

// PDF to markdown conversion
ipcMain.handle('convert-pdf-to-markdown', async (event, pdf_path) => {
  try {
    console.log('Converting PDF to markdown:', pdf_path);
    const result = await pdf_markdown_converter.convert_pdf_to_markdown(pdf_path);
    
    // Update the active tab with markdown content if conversion successful
    if (result.success) {
      const active_tab = pdf_tab_manager.get_active_tab();
      if (active_tab) {
        pdf_tab_manager.set_markdown_content(active_tab.id, result.markdown);
      }
    }
    
    return result;
  } catch (error) {
    console.error('Markdown conversion error:', error);
    return {
      success: false,
      error: error.message
    };
  }
});

ipcMain.handle('set-tab-view-mode', async (event, tab_id, view_mode) => {
  return pdf_tab_manager.set_view_mode(tab_id, view_mode);
});

function extract_paragraphs(text) {
  console.log('Extracting paragraphs from text...');
  
  // Split into paragraphs and filter out empty ones
  const raw_paragraphs = text.split(/\n\s*\n/).filter(p => p.trim().length > 0);
  console.log(`Found ${raw_paragraphs.length} raw paragraphs`);
  
  // Limit number of paragraphs to prevent memory issues
  const max_paragraphs = 2000;
  const paragraphs_to_process = raw_paragraphs.slice(0, max_paragraphs);
  
  if (raw_paragraphs.length > max_paragraphs) {
    console.log(`Limited to first ${max_paragraphs} paragraphs`);
  }
  
  const paragraph_data = [];
  let current_position = 0;
  
  for (let i = 0; i < paragraphs_to_process.length; i++) {
    const paragraph = paragraphs_to_process[i].trim();
    
    // Skip very short paragraphs (likely page numbers, headers, etc.)
    if (paragraph.length < 20) {
      continue;
    }
    
    // Limit paragraph length to prevent UI issues
    let display_paragraph = paragraph;
    if (paragraph.length > 5000) {
      display_paragraph = paragraph.substring(0, 5000) + '... [paragraph truncated]';
    }
    
    // Use simpler position tracking to avoid performance issues
    paragraph_data.push({
      id: i,
      text: display_paragraph,
      original_length: paragraph.length,
      start_position: current_position,
      end_position: current_position + paragraph.length
    });
    
    current_position += paragraph.length + 2; // +2 for paragraph separator
  }
  
  console.log(`Processed ${paragraph_data.length} paragraphs for display`);
  return paragraph_data;
}