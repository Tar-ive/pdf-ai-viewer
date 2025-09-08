const { ipcRenderer } = require('electron');

class Enhanced_PDF_Renderer {
    constructor() {
        this.pdf_document = null;
        this.current_page = 1;
        this.total_pages = 0;
        this.scale = 1.5;
        this.text_layers = new Map();
        this.rendered_pages = new Map();
        this.pdf_js_ready = false;
        
        this.init_pdf_js().then(() => {
            this.pdf_js_ready = true;
        });
    }
    
    async init_pdf_js() {
        // Initialize PDF.js - wait for it to load
        return new Promise((resolve) => {
            const checkPdfjs = () => {
                if (window.pdfjsLib) {
                    window.pdfjsLib.GlobalWorkerOptions.workerSrc = '../node_modules/pdfjs-dist/build/pdf.worker.js';
                    this.pdfjsLib = window.pdfjsLib;
                    console.log('PDF.js initialized successfully');
                    resolve();
                } else {
                    console.log('Waiting for PDF.js to load...');
                    setTimeout(checkPdfjs, 100);
                }
            };
            checkPdfjs();
        });
    }
    
    async load_pdf_file(file_path) {
        try {
            console.log('Loading PDF with visual rendering:', file_path);
            
            // Wait for PDF.js to be ready
            if (!this.pdf_js_ready) {
                console.log('PDF.js not ready, waiting...');
                await new Promise(resolve => {
                    const checkReady = () => {
                        if (this.pdf_js_ready) {
                            resolve();
                        } else {
                            setTimeout(checkReady, 100);
                        }
                    };
                    checkReady();
                });
            }
            
            if (!this.pdfjsLib) {
                throw new Error('PDF.js library not loaded');
            }
            
            // Load PDF document
            const loading_task = this.pdfjsLib.getDocument(file_path);
            this.pdf_document = await loading_task.promise;
            this.total_pages = this.pdf_document.numPages;
            
            console.log(`PDF loaded: ${this.total_pages} pages`);
            
            // Also get text data for AI processing
            const text_data = await ipcRenderer.invoke('parse-pdf', file_path);
            this.text_data = text_data;
            
            return {
                success: true,
                total_pages: this.total_pages,
                text_data: text_data
            };
        } catch (error) {
            console.error('Enhanced PDF loading error:', error);
            console.log('Falling back to text-only mode');
            
            // Fallback to text-only parsing
            const text_data = await ipcRenderer.invoke('parse-pdf', file_path);
            if (text_data.success) {
                this.text_data = text_data;
                return {
                    success: true,
                    fallback_to_text: true,
                    text_data: text_data
                };
            }
            
            return {
                success: false,
                error: error.message
            };
        }
    }
    
    async render_page(page_num, canvas, text_layer_div) {
        try {
            if (!this.pdf_document) {
                throw new Error('PDF document not loaded');
            }
            
            console.log(`Rendering page ${page_num}`);
            
            // Get page
            const page = await this.pdf_document.getPage(page_num);
            const viewport = page.getViewport({ scale: this.scale });
            
            // Setup canvas
            const context = canvas.getContext('2d');
            canvas.height = viewport.height;
            canvas.width = viewport.width;
            
            // Render PDF page to canvas
            const render_context = {
                canvasContext: context,
                viewport: viewport
            };
            await page.render(render_context).promise;
            
            // Get text content for selection
            const text_content = await page.getTextContent();
            
            // Setup text layer for selection
            text_layer_div.innerHTML = '';
            text_layer_div.style.position = 'absolute';
            text_layer_div.style.left = '0';
            text_layer_div.style.top = '0';
            text_layer_div.style.width = viewport.width + 'px';
            text_layer_div.style.height = viewport.height + 'px';
            text_layer_div.style.overflow = 'hidden';
            text_layer_div.style.opacity = '0'; // Invisible but clickable
            text_layer_div.style.lineHeight = '1.0';
            
            // Create selectable text elements
            await this.create_text_selection_layer(text_content, viewport, text_layer_div, page_num);
            
            // Store rendered page data
            this.rendered_pages.set(page_num, {
                viewport: viewport,
                text_content: text_content
            });
            
            return { success: true };
            
        } catch (error) {
            console.error(`Error rendering page ${page_num}:`, error);
            return { success: false, error: error.message };
        }
    }
    
    async create_text_selection_layer(text_content, viewport, container, page_num) {
        // Create text items that match the PDF layout exactly
        const text_div_properties = {
            fontSize: '1px', // Will be scaled by transform
            fontFamily: 'sans-serif'
        };
        
        text_content.items.forEach((text_item, index) => {
            const text_element = document.createElement('span');
            text_element.textContent = text_item.str;
            text_element.style.position = 'absolute';
            text_element.style.whiteSpace = 'pre';
            text_element.style.pointerEvents = 'all';
            text_element.style.cursor = 'pointer';
            text_element.style.backgroundColor = 'transparent';
            text_element.dataset.pageNum = page_num;
            text_element.dataset.textIndex = index;
            
            // Apply transform to position text exactly
            const transform = text_item.transform;
            const font_size = Math.sqrt(transform[0] * transform[0] + transform[1] * transform[1]);
            
            text_element.style.fontSize = font_size + 'px';
            text_element.style.left = transform[4] + 'px';
            text_element.style.top = (viewport.height - transform[5] - font_size) + 'px';
            
            // Add selection functionality
            text_element.addEventListener('click', (e) => {
                this.handle_text_selection(e, text_item, page_num);
            });
            
            text_element.addEventListener('mouseenter', (e) => {
                e.target.style.backgroundColor = 'rgba(255, 255, 0, 0.3)';
            });
            
            text_element.addEventListener('mouseleave', (e) => {
                if (!e.target.classList.contains('selected')) {
                    e.target.style.backgroundColor = 'transparent';
                }
            });
            
            container.appendChild(text_element);
        });
    }
    
    handle_text_selection(event, text_item, page_num) {
        // Clear previous selections
        document.querySelectorAll('.selected').forEach(el => {
            el.classList.remove('selected');
            el.style.backgroundColor = 'transparent';
        });
        
        // Select current text
        event.target.classList.add('selected');
        event.target.style.backgroundColor = 'rgba(0, 123, 255, 0.3)';
        
        // Find the sentence and paragraph context
        const selected_text = text_item.str.trim();
        
        // Find context from the text data
        const context_info = this.find_text_context(selected_text, page_num);
        
        // Show question popup
        this.show_question_popup(selected_text, context_info);
    }
    
    find_text_context(selected_text, page_num) {
        if (!this.text_data || !this.text_data.success) {
            return {
                sentence: selected_text,
                paragraph: selected_text,
                page: page_num
            };
        }
        
        // Find the paragraph containing this text
        const paragraphs = this.text_data.paragraphs;
        let context_paragraph = selected_text;
        
        for (const paragraph of paragraphs) {
            if (paragraph.text.includes(selected_text)) {
                context_paragraph = paragraph.text;
                break;
            }
        }
        
        // Try to find the sentence containing the selected text
        const sentences = context_paragraph.split(/[.!?]+/).filter(s => s.trim().length > 0);
        let context_sentence = selected_text;
        
        for (const sentence of sentences) {
            if (sentence.includes(selected_text)) {
                context_sentence = sentence.trim();
                break;
            }
        }
        
        return {
            sentence: context_sentence,
            paragraph: context_paragraph,
            page: page_num
        };
    }
    
    show_question_popup(selected_text, context_info) {
        const popup = document.getElementById('question_popup');
        const overlay = document.getElementById('popup_overlay');
        const selected_text_display = document.getElementById('selected_text_display');
        const paragraph_context_display = document.getElementById('paragraph_context_display');
        const question_input = document.getElementById('question_input');
        const ai_response_section = document.getElementById('ai_response_section');
        const ai_response_display = document.getElementById('ai_response_display');
        
        selected_text_display.textContent = context_info.sentence;
        paragraph_context_display.textContent = context_info.paragraph;
        question_input.value = '';
        ai_response_display.textContent = '';
        ai_response_section.style.display = 'none';
        
        // Store context for AI query
        this.current_selection = {
            highlighted_text: context_info.sentence,
            paragraph_context: context_info.paragraph
        };
        
        popup.style.display = 'block';
        overlay.style.display = 'block';
        
        setTimeout(() => question_input.focus(), 100);
    }
    
    async submit_question(question) {
        if (!this.current_selection) {
            throw new Error('No text selected');
        }
        
        const query_data = {
            question: question,
            highlighted_text: this.current_selection.highlighted_text,
            paragraph_context: this.current_selection.paragraph_context
        };
        
        return await ipcRenderer.invoke('query-ollama-stream', query_data);
    }
    
    // Page navigation methods
    async go_to_page(page_num) {
        if (page_num < 1 || page_num > this.total_pages) {
            return false;
        }
        
        this.current_page = page_num;
        return true;
    }
    
    next_page() {
        if (this.current_page < this.total_pages) {
            this.current_page++;
            return true;
        }
        return false;
    }
    
    prev_page() {
        if (this.current_page > 1) {
            this.current_page--;
            return true;
        }
        return false;
    }
    
    zoom_in() {
        this.scale = Math.min(this.scale + 0.25, 3.0);
    }
    
    zoom_out() {
        this.scale = Math.max(this.scale - 0.25, 0.5);
    }
}

window.Enhanced_PDF_Renderer = Enhanced_PDF_Renderer;