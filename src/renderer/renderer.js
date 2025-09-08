const { ipcRenderer } = require('electron');

class PDF_AI_Viewer {
    constructor() {
        this.current_pdf_data = null;
        this.current_paragraphs = [];
        this.selected_text = null;
        this.selected_paragraph = null;
        this.current_popup_position = null;
        this.enhanced_renderer = null;
        this.view_mode = 'text'; // 'visual', 'text', or 'markdown' - default to text mode for stability
        this.current_tab_id = null;
        this.tabs = new Map(); // Local tab cache
        
        this.init_enhanced_renderer();
        this.init_event_listeners();
        this.init_ipc_listeners();
        this.load_existing_tabs();
    }
    
    init_enhanced_renderer() {
        // Initialize Enhanced PDF Renderer if available
        if (window.Enhanced_PDF_Renderer) {
            console.log('Initializing Enhanced PDF Renderer');
            this.enhanced_renderer = new Enhanced_PDF_Renderer();
        } else {
            console.log('Enhanced_PDF_Renderer not available, waiting...');
            // Try again after a delay for PDF.js to load
            setTimeout(() => {
                if (window.Enhanced_PDF_Renderer) {
                    console.log('Enhanced PDF Renderer now available');
                    this.enhanced_renderer = new Enhanced_PDF_Renderer();
                } else {
                    console.warn('Enhanced PDF Renderer not available, some features may be limited');
                }
            }, 1000);
        }
    }
    
    init_event_listeners() {
        console.log('Initializing event listeners...');
        const load_pdf_btn = document.getElementById('load_pdf_btn');
        const close_popup_btn = document.getElementById('close_popup_btn');
        const submit_question_btn = document.getElementById('submit_question_btn');
        const popup_overlay = document.getElementById('popup_overlay');
        const question_input = document.getElementById('question_input');
        
        // Check if elements exist
        console.log('load_pdf_btn:', load_pdf_btn);
        console.log('Elements found:', {
            load_pdf_btn: !!load_pdf_btn,
            close_popup_btn: !!close_popup_btn,
            submit_question_btn: !!submit_question_btn
        });
        
        // History panel controls
        const toggle_history_btn = document.getElementById('toggle_history_btn');
        const close_history_btn = document.getElementById('close_history_btn');
        const export_conversations_btn = document.getElementById('export_conversations_btn');
        const refresh_history_btn = document.getElementById('refresh_history_btn');
        
        // Tab controls
        const load_another_pdf_btn = document.getElementById('load_another_pdf_btn');
        
        // PDF controls
        const prev_page_btn = document.getElementById('prev_page_btn');
        const next_page_btn = document.getElementById('next_page_btn');
        const zoom_in_btn = document.getElementById('zoom_in_btn');
        const zoom_out_btn = document.getElementById('zoom_out_btn');
        const switch_view_btn = document.getElementById('switch_view_btn');
        const markdown_view_btn = document.getElementById('markdown_view_btn');
        const convert_to_markdown_btn = document.getElementById('convert_to_markdown_btn');
        
        load_pdf_btn.addEventListener('click', () => {
            console.log('Load PDF button clicked!');
            this.load_pdf_file();
        });
        close_popup_btn.addEventListener('click', () => this.close_popup());
        submit_question_btn.addEventListener('click', () => this.submit_question());
        popup_overlay.addEventListener('click', () => this.close_popup());
        
        // History panel events
        toggle_history_btn.addEventListener('click', () => this.toggle_history_panel());
        close_history_btn.addEventListener('click', () => this.close_history_panel());
        export_conversations_btn.addEventListener('click', () => this.export_conversations());
        refresh_history_btn.addEventListener('click', () => this.refresh_history());
        
        // Tab events
        load_another_pdf_btn.addEventListener('click', () => this.load_pdf_file());
        
        // PDF navigation controls
        prev_page_btn.addEventListener('click', () => this.prev_page());
        next_page_btn.addEventListener('click', () => this.next_page());
        zoom_in_btn.addEventListener('click', () => this.zoom_in());
        zoom_out_btn.addEventListener('click', () => this.zoom_out());
        switch_view_btn.addEventListener('click', () => this.switch_view_mode());
        markdown_view_btn.addEventListener('click', () => this.switch_to_markdown_view());
        convert_to_markdown_btn.addEventListener('click', () => this.convert_current_pdf_to_markdown());
        
        question_input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                this.submit_question();
            }
        });
    }
    
    init_ipc_listeners() {
        ipcRenderer.on('ollama-stream-chunk', (event, chunk) => {
            this.append_stream_response(chunk);
        });
    }
    
    async load_existing_tabs() {
        try {
            const tabs = await ipcRenderer.invoke('get-all-tabs');
            tabs.forEach(tab => {
                this.tabs.set(tab.id, tab);
            });
            
            if (tabs.length > 0) {
                const active_tab = await ipcRenderer.invoke('get-active-tab');
                if (active_tab) {
                    this.current_tab_id = active_tab.id;
                    this.load_tab_data(active_tab);
                }
            }
            
            this.update_tabs_ui();
        } catch (error) {
            console.log('No existing tabs to load');
        }
    }
    
    async load_pdf_file() {
        console.log('load_pdf_file() called');
        try {
            this.show_loading_state();
            
            const file_path = await ipcRenderer.invoke('select-pdf-file');
            if (!file_path) {
                this.show_no_pdf_state();
                return;
            }
            
            const pdf_result = await ipcRenderer.invoke('parse-pdf', file_path);
            
            if (pdf_result.success) {
                // Update local tab data with complete information including file path
                if (pdf_result.tab_id) {
                    this.current_tab_id = pdf_result.tab_id;
                    // Ensure the tab data includes the file path
                    const complete_tab_data = {
                        id: pdf_result.tab_id,
                        name: pdf_result.tab_name,
                        display_name: pdf_result.tab_name,
                        path: file_path, // Store the file path explicitly
                        ...pdf_result
                    };
                    this.tabs.set(pdf_result.tab_id, complete_tab_data);
                }
                
                this.current_pdf_data = pdf_result;
                this.current_paragraphs = pdf_result.paragraphs;
                this.render_current_content();
                this.update_tabs_ui();
                this.show_pdf_controls();
            } else {
                this.show_error('Failed to load PDF: ' + pdf_result.error);
                this.show_no_pdf_state();
            }
        } catch (error) {
            console.error('PDF loading error:', error);
            this.show_error('Unexpected error loading PDF');
            this.show_no_pdf_state();
        }
    }
    
    show_loading_state() {
        document.getElementById('loading_state').style.display = 'flex';
        document.getElementById('no_pdf_state').style.display = 'none';
        document.getElementById('pdf_content').style.display = 'none';
    }
    
    show_no_pdf_state() {
        document.getElementById('loading_state').style.display = 'none';
        document.getElementById('no_pdf_state').style.display = 'flex';
        document.getElementById('pdf_content').style.display = 'none';
        document.getElementById('pdf_visual_content').style.display = 'none';
        document.getElementById('pdf_markdown_content').style.display = 'none';
        document.getElementById('pdf_controls').style.display = 'none';
        document.getElementById('pdf_tabs').style.display = 'none';
    }
    
    show_pdf_controls() {
        document.getElementById('pdf_controls').style.display = 'flex';
        if (this.tabs.size > 0) {
            document.getElementById('pdf_tabs').style.display = 'flex';
        }
    }
    
    render_current_content() {
        if (this.view_mode === 'markdown') {
            this.render_markdown_content();
        } else {
            this.render_pdf_content();
        }
        this.update_view_controls();
    }
    
    render_markdown_content() {
        const current_tab = this.tabs.get(this.current_tab_id);
        if (!current_tab || !current_tab.markdown_content) {
            // Show message to convert to markdown first
            const markdown_display = document.getElementById('pdf_markdown_display');
            markdown_display.innerHTML = `
                <div style="text-align: center; padding: 3rem; color: #666;">
                    <h3>Markdown View</h3>
                    <p>This PDF has not been converted to markdown yet.</p>
                    <p>Click the "Convert to MD" button to convert this PDF to markdown format with OCR support.</p>
                </div>
            `;
        } else {
            // Render markdown content
            const markdown_display = document.getElementById('pdf_markdown_display');
            // Simple markdown to HTML conversion (basic)
            let html_content = this.markdown_to_html(current_tab.markdown_content);
            markdown_display.innerHTML = html_content;
        }
        
        // Hide other views
        document.getElementById('loading_state').style.display = 'none';
        document.getElementById('no_pdf_state').style.display = 'none';
        document.getElementById('pdf_content').style.display = 'none';
        document.getElementById('pdf_visual_content').style.display = 'none';
        document.getElementById('pdf_markdown_content').style.display = 'block';
    }
    
    markdown_to_html(markdown) {
        // Basic markdown to HTML conversion
        let html = markdown
            // Headers
            .replace(/^### (.*$)/gm, '<h3>$1</h3>')
            .replace(/^## (.*$)/gm, '<h2>$1</h2>')
            .replace(/^# (.*$)/gm, '<h1>$1</h1>')
            // Bold and italic
            .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
            .replace(/\*(.*?)\*/g, '<em>$1</em>')
            // Line breaks
            .replace(/\n\n/g, '</p><p>')
            // Lists (basic)
            .replace(/^- (.*$)/gm, '<li>$1</li>')
            .replace(/(<li>.*<\/li>)/s, '<ul>$1</ul>');
        
        // Wrap in paragraphs
        html = '<p>' + html + '</p>';
        
        return html;
    }
    
    update_view_controls() {
        const switch_view_btn = document.getElementById('switch_view_btn');
        const markdown_view_btn = document.getElementById('markdown_view_btn');
        
        if (this.view_mode === 'markdown') {
            switch_view_btn.textContent = 'Text View';
            markdown_view_btn.style.backgroundColor = '#007bff';
            markdown_view_btn.style.color = 'white';
        } else {
            switch_view_btn.textContent = 'Visual View';
            markdown_view_btn.style.backgroundColor = '';
            markdown_view_btn.style.color = '';
        }
    }
    
    async switch_to_markdown_view() {
        this.view_mode = 'markdown';
        this.render_current_content();
    }
    
    async convert_current_pdf_to_markdown() {
        if (!this.current_tab_id) {
            this.show_error('No PDF loaded to convert');
            return;
        }
        
        // Get fresh tab data from main process to ensure we have the path
        let current_tab;
        try {
            current_tab = await ipcRenderer.invoke('get-active-tab');
            if (!current_tab || !current_tab.path) {
                this.show_error('Cannot find current PDF tab or path');
                return;
            }
        } catch (error) {
            this.show_error('Failed to get tab information: ' + error.message);
            return;
        }
        
        try {
            // Show loading state
            this.show_loading_state();
            
            console.log('Converting PDF to markdown with path:', current_tab.path);
            const result = await ipcRenderer.invoke('convert-pdf-to-markdown', current_tab.path);
            
            if (result.success) {
                // Update tab data with markdown content
                current_tab.markdown_content = result.markdown;
                this.tabs.set(this.current_tab_id, current_tab);
                
                // Switch to markdown view
                this.view_mode = 'markdown';
                this.render_current_content();
                
                this.show_error(`✅ PDF converted to markdown successfully! ${result.pages} pages processed.`);
            } else {
                this.show_error('Failed to convert PDF to markdown: ' + result.error);
                this.render_current_content(); // Go back to previous view
            }
        } catch (error) {
            console.error('Markdown conversion error:', error);
            this.show_error('Failed to convert PDF to markdown: ' + error.message);
            this.render_current_content();
        }
    }
    
    update_tabs_ui() {
        const tabs_container = document.getElementById('tabs_container');
        tabs_container.innerHTML = '';
        
        for (const tab of this.tabs.values()) {
            // Ensure tab has required properties
            if (!tab.id) {
                console.warn('Tab missing ID, skipping:', tab);
                continue;
            }
            
            const tab_element = document.createElement('div');
            tab_element.className = `tab_item ${tab.id === this.current_tab_id ? 'active' : ''}`;
            
            tab_element.innerHTML = `
                <span class="tab_name">${tab.display_name || tab.name || 'Untitled'}</span>
                <button class="tab_close">&times;</button>
            `;
            
            // Store tab ID as data attribute for reliable access
            const tab_id = tab.id;
            tab_element.setAttribute('data-tab-id', tab_id);
            
            tab_element.addEventListener('click', (e) => {
                const stored_tab_id = tab_element.getAttribute('data-tab-id');
                console.log('Tab clicked with ID:', stored_tab_id);
                if (e.target.classList.contains('tab_close')) {
                    this.close_tab(stored_tab_id);
                } else {
                    this.switch_tab(stored_tab_id);
                }
            });
            
            tabs_container.appendChild(tab_element);
        }
    }
    
    async switch_tab(tab_id) {
        try {
            const tab_data = await ipcRenderer.invoke('switch-tab', tab_id);
            this.current_tab_id = tab_id;
            this.tabs.set(tab_id, tab_data);
            this.load_tab_data(tab_data);
            this.update_tabs_ui();
        } catch (error) {
            console.error('Error switching tab:', error);
            this.show_error('Failed to switch tab: ' + error.message);
        }
    }
    
    async close_tab(tab_id) {
        try {
            const closed = await ipcRenderer.invoke('close-tab', tab_id);
            if (closed) {
                this.tabs.delete(tab_id);
                
                if (this.current_tab_id === tab_id) {
                    // Switch to another tab or show no PDF state
                    if (this.tabs.size > 0) {
                        const remaining_tabs = Array.from(this.tabs.values());
                        this.switch_tab(remaining_tabs[0].id);
                    } else {
                        this.current_tab_id = null;
                        this.show_no_pdf_state();
                    }
                }
                
                this.update_tabs_ui();
            }
        } catch (error) {
            console.error('Error closing tab:', error);
            this.show_error('Failed to close tab: ' + error.message);
        }
    }
    
    load_tab_data(tab_data) {
        this.current_pdf_data = tab_data;
        this.current_paragraphs = tab_data.paragraphs || [];
        this.view_mode = tab_data.view_mode || 'visual'; // Default to visual mode
        this.render_current_content();
    }
    
    async render_current_view() {
        if (this.view_mode === 'visual') {
            await this.render_visual_pdf();
        } else {
            this.render_text_pdf();
        }
    }
    
    async render_visual_pdf() {
        if (!this.enhanced_renderer) {
            console.error('Enhanced renderer not available, falling back to text mode');
            this.view_mode = 'text';
            this.render_text_pdf();
            return;
        }
        
        // Get the current tab to load PDF file
        const current_tab = this.tabs.get(this.current_tab_id);
        if (!current_tab || !current_tab.path) {
            console.error('No PDF path available for visual rendering');
            this.render_text_pdf();
            return;
        }
        
        try {
            // Load PDF if not already loaded or if different file
            if (!this.enhanced_renderer.pdf_document || this.enhanced_renderer.current_file !== current_tab.path) {
                console.log('Loading PDF for visual rendering:', current_tab.path);
                await this.enhanced_renderer.load_pdf_file(current_tab.path);
                this.enhanced_renderer.current_file = current_tab.path;
            }
            
            const canvas = document.getElementById('pdf_canvas');
            const text_layer = document.getElementById('text_selection_layer');
            
            await this.enhanced_renderer.render_page(
                this.enhanced_renderer.current_page, 
                canvas, 
                text_layer
            );
            
            document.getElementById('loading_state').style.display = 'none';
            document.getElementById('no_pdf_state').style.display = 'none';
            document.getElementById('pdf_content').style.display = 'none';
            document.getElementById('pdf_visual_content').style.display = 'flex';
            document.getElementById('pdf_controls').style.display = 'flex';
        } catch (error) {
            console.error('Error rendering visual PDF:', error);
            this.show_error('Failed to render PDF visually, switching to text mode');
            this.view_mode = 'text';
            this.render_text_pdf();
        }
    }
    
    render_text_pdf() {
        // Use the original text rendering method
        this.render_pdf_content();
        
        document.getElementById('loading_state').style.display = 'none';
        document.getElementById('no_pdf_state').style.display = 'none';
        document.getElementById('pdf_visual_content').style.display = 'none';
        document.getElementById('pdf_content').style.display = 'block';
        document.getElementById('pdf_controls').style.display = 'flex';
    }
    
    update_controls() {
        const page_info = document.getElementById('page_info');
        const zoom_info = document.getElementById('zoom_info');
        const switch_view_btn = document.getElementById('switch_view_btn');
        const prev_page_btn = document.getElementById('prev_page_btn');
        const next_page_btn = document.getElementById('next_page_btn');
        
        if (this.enhanced_renderer) {
            page_info.textContent = `Page ${this.enhanced_renderer.current_page} of ${this.enhanced_renderer.total_pages}`;
            zoom_info.textContent = `${Math.round(this.enhanced_renderer.scale * 100)}%`;
            
            prev_page_btn.disabled = this.enhanced_renderer.current_page <= 1;
            next_page_btn.disabled = this.enhanced_renderer.current_page >= this.enhanced_renderer.total_pages;
        }
        
        switch_view_btn.textContent = this.view_mode === 'visual' ? 'Text View' : 'Visual View';
    }
    
    async switch_view_mode() {
        this.view_mode = this.view_mode === 'visual' ? 'text' : 'visual';
        await this.render_current_view();
        this.update_controls();
    }
    
    async prev_page() {
        if (this.enhanced_renderer && this.enhanced_renderer.prev_page()) {
            if (this.view_mode === 'visual') {
                await this.render_visual_pdf();
            }
            this.update_controls();
        }
    }
    
    async next_page() {
        if (this.enhanced_renderer && this.enhanced_renderer.next_page()) {
            if (this.view_mode === 'visual') {
                await this.render_visual_pdf();
            }
            this.update_controls();
        }
    }
    
    async zoom_in() {
        if (this.enhanced_renderer) {
            this.enhanced_renderer.zoom_in();
            if (this.view_mode === 'visual') {
                await this.render_visual_pdf();
            }
            this.update_controls();
        }
    }
    
    async zoom_out() {
        if (this.enhanced_renderer) {
            this.enhanced_renderer.zoom_out();
            if (this.view_mode === 'visual') {
                await this.render_visual_pdf();
            }
            this.update_controls();
        }
    }
    
    render_pdf_content() {
        const pdf_text_display = document.getElementById('pdf_text_display');
        pdf_text_display.innerHTML = '';
        
        this.current_paragraphs.forEach((paragraph, index) => {
            const paragraph_element = document.createElement('div');
            paragraph_element.className = 'paragraph';
            paragraph_element.dataset.paragraphId = index;
            
            const sentences = this.split_into_sentences(paragraph.text);
            
            sentences.forEach((sentence, sentence_index) => {
                if (sentence.trim().length === 0) return;
                
                const sentence_element = document.createElement('span');
                sentence_element.className = 'sentence';
                sentence_element.textContent = sentence + ' ';
                sentence_element.dataset.sentenceId = sentence_index;
                sentence_element.dataset.paragraphId = index;
                
                sentence_element.addEventListener('click', (e) => {
                    this.handle_sentence_selection(e, sentence, paragraph.text, index);
                });
                
                paragraph_element.appendChild(sentence_element);
            });
            
            pdf_text_display.appendChild(paragraph_element);
        });
        
        document.getElementById('loading_state').style.display = 'none';
        document.getElementById('no_pdf_state').style.display = 'none';
        document.getElementById('pdf_content').style.display = 'block';
    }
    
    split_into_sentences(text) {
        return text.split(/(?<=[.!?])\s+/).filter(sentence => sentence.trim().length > 0);
    }
    
    handle_sentence_selection(event, sentence, paragraph, paragraph_id) {
        // Clear previous selections
        document.querySelectorAll('.sentence.selected').forEach(el => {
            el.classList.remove('selected');
        });
        
        // Select current sentence
        event.target.classList.add('selected');
        
        this.selected_text = sentence.trim();
        this.selected_paragraph = paragraph;
        
        // Position popup near the clicked sentence
        const rect = event.target.getBoundingClientRect();
        this.current_popup_position = {
            x: rect.left + (rect.width / 2),
            y: rect.top + rect.height
        };
        
        this.show_question_popup();
    }
    
    show_question_popup() {
        const selected_text_display = document.getElementById('selected_text_display');
        const paragraph_context_display = document.getElementById('paragraph_context_display');
        const question_input = document.getElementById('question_input');
        const ai_response_section = document.getElementById('ai_response_section');
        const ai_response_display = document.getElementById('ai_response_display');
        
        selected_text_display.textContent = this.selected_text;
        paragraph_context_display.textContent = this.selected_paragraph;
        question_input.value = '';
        ai_response_display.textContent = '';
        ai_response_section.style.display = 'none';
        
        document.getElementById('question_popup').style.display = 'block';
        document.getElementById('popup_overlay').style.display = 'block';
        
        // Focus on question input
        setTimeout(() => question_input.focus(), 100);
    }
    
    close_popup() {
        document.getElementById('question_popup').style.display = 'none';
        document.getElementById('popup_overlay').style.display = 'none';
        
        // Clear sentence selection
        document.querySelectorAll('.sentence.selected').forEach(el => {
            el.classList.remove('selected');
        });
        
        this.selected_text = null;
        this.selected_paragraph = null;
    }
    
    async submit_question() {
        const question_input = document.getElementById('question_input');
        const question = question_input.value.trim();
        
        if (!question) {
            alert('Please enter a question');
            return;
        }
        
        if (!this.selected_text || !this.selected_paragraph) {
            alert('No text selected');
            return;
        }
        
        const ai_response_section = document.getElementById('ai_response_section');
        const ai_response_display = document.getElementById('ai_response_display');
        const loading_indicator = document.getElementById('loading_indicator');
        const submit_btn = document.getElementById('submit_question_btn');
        
        // Show loading state
        ai_response_section.style.display = 'block';
        ai_response_display.textContent = '';
        loading_indicator.style.display = 'flex';
        submit_btn.disabled = true;
        submit_btn.textContent = 'Asking AI...';
        
        try {
            const query_data = {
                question: question,
                highlighted_text: this.selected_text,
                paragraph_context: this.selected_paragraph
            };
            
            // Use streaming response
            const result = await ipcRenderer.invoke('query-ollama-stream', query_data);
            
            loading_indicator.style.display = 'none';
            
            if (result.success) {
                // Response will be populated via stream chunks
                if (!ai_response_display.textContent) {
                    ai_response_display.textContent = result.response || 'No response received';
                }
            } else {
                ai_response_display.innerHTML = `<div class="error_message">${result.error}</div>`;
            }
        } catch (error) {
            console.error('Question submission error:', error);
            loading_indicator.style.display = 'none';
            ai_response_display.innerHTML = `<div class="error_message">Failed to get AI response: ${error.message}</div>`;
        } finally {
            submit_btn.disabled = false;
            submit_btn.textContent = 'Ask AI';
        }
    }
    
    append_stream_response(chunk) {
        const ai_response_display = document.getElementById('ai_response_display');
        ai_response_display.textContent += chunk;
        
        // Auto-scroll to bottom of response
        ai_response_display.scrollTop = ai_response_display.scrollHeight;
    }
    
    async toggle_history_panel() {
        const history_panel = document.getElementById('history_panel');
        if (history_panel.style.display === 'none' || !history_panel.style.display) {
            await this.show_history_panel();
        } else {
            this.close_history_panel();
        }
    }
    
    async show_history_panel() {
        const history_panel = document.getElementById('history_panel');
        history_panel.style.display = 'block';
        await this.load_conversation_history();
        await this.load_conversation_stats();
    }
    
    close_history_panel() {
        const history_panel = document.getElementById('history_panel');
        history_panel.style.display = 'none';
    }
    
    async load_conversation_stats() {
        try {
            const stats = await ipcRenderer.invoke('get-conversation-stats');
            
            document.getElementById('total_sessions_stat').textContent = stats.total_sessions;
            document.getElementById('total_conversations_stat').textContent = stats.total_conversations;
            document.getElementById('unique_pdfs_stat').textContent = stats.unique_pdfs;
            document.getElementById('current_session_stat').textContent = stats.current_session_conversations;
        } catch (error) {
            console.error('Failed to load conversation stats:', error);
        }
    }
    
    async load_conversation_history() {
        const history_loading = document.getElementById('history_loading');
        const conversation_list = document.getElementById('conversation_list');
        
        try {
            history_loading.style.display = 'block';
            conversation_list.innerHTML = '';
            
            const conversations = await ipcRenderer.invoke('get-recent-conversations', 20);
            
            if (conversations.length === 0) {
                conversation_list.innerHTML = '<p class="no_conversations">No conversations yet. Start by asking questions about PDF text!</p>';
            } else {
                conversations.forEach(conv => {
                    const conv_element = this.create_conversation_element(conv);
                    conversation_list.appendChild(conv_element);
                });
            }
        } catch (error) {
            console.error('Failed to load conversation history:', error);
            conversation_list.innerHTML = '<p class="error_message">Failed to load conversation history</p>';
        } finally {
            history_loading.style.display = 'none';
        }
    }
    
    create_conversation_element(conversation) {
        const conv_div = document.createElement('div');
        conv_div.className = 'conversation_item';
        
        const date = new Date(conversation.timestamp);
        const formatted_date = date.toLocaleDateString() + ' ' + date.toLocaleTimeString();
        
        conv_div.innerHTML = `
            <div class="conversation_header">
                <span class="conversation_date">${formatted_date}</span>
                <span class="conversation_pdf">${conversation.session_info.pdf_name}</span>
            </div>
            <div class="conversation_question">
                <strong>Q:</strong> ${conversation.question}
            </div>
            <div class="conversation_text">
                <strong>Selected:</strong> "${conversation.selected_text.substring(0, 100)}${conversation.selected_text.length > 100 ? '...' : ''}"
            </div>
            <div class="conversation_response">
                <strong>A:</strong> ${conversation.ai_response.substring(0, 200)}${conversation.ai_response.length > 200 ? '...' : ''}
            </div>
        `;
        
        return conv_div;
    }
    
    async export_conversations() {
        try {
            const export_path = await ipcRenderer.invoke('export-conversations');
            if (export_path) {
                alert(`Conversations exported to: ${export_path}`);
            } else {
                alert('Failed to export conversations');
            }
        } catch (error) {
            console.error('Export error:', error);
            alert('Failed to export conversations: ' + error.message);
        }
    }
    
    async refresh_history() {
        await this.load_conversation_history();
        await this.load_conversation_stats();
    }
    
    show_error(message) {
        console.error(message);
        // Could implement a toast notification system here
        alert(message);
    }
}

// Initialize the application when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    console.log('DOM loaded, initializing PDF_AI_Viewer...');
    try {
        const viewer = new PDF_AI_Viewer();
        console.log('PDF_AI_Viewer initialized successfully');
        window.viewer = viewer; // Make it accessible for debugging
    } catch (error) {
        console.error('Error initializing PDF_AI_Viewer:', error);
    }
});