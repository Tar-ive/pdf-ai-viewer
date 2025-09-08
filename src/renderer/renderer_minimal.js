const { ipcRenderer } = require('electron');

class PDF_AI_Viewer {
    constructor() {
        this.current_pdf_data = null;
        this.current_tab_id = null;
        this.tabs = new Map();
        this.selected_text = null;
        this.selected_paragraph = null;
        
        this.init_event_listeners();
        this.init_ipc_listeners();
        this.load_existing_tabs();
    }
    
    init_event_listeners() {
        // Core buttons
        document.getElementById('load_pdf_btn')?.addEventListener('click', () => this.load_pdf_file());
        document.getElementById('load_another_pdf_btn')?.addEventListener('click', () => this.load_pdf_file());
        
        // History panel
        document.getElementById('toggle_history_btn')?.addEventListener('click', () => this.toggle_history_panel());
        document.getElementById('close_history_btn')?.addEventListener('click', () => this.close_history_panel());
        document.getElementById('export_conversations_btn')?.addEventListener('click', () => this.export_conversations());
        document.getElementById('refresh_history_btn')?.addEventListener('click', () => this.refresh_history());
        
        // Popup controls
        document.getElementById('close_popup_btn')?.addEventListener('click', () => this.close_popup());
        document.getElementById('submit_question_btn')?.addEventListener('click', () => this.submit_question());
        document.getElementById('popup_overlay')?.addEventListener('click', () => this.close_popup());
        
        // View controls
        document.getElementById('switch_view_btn')?.addEventListener('click', () => this.switch_view_mode());
        document.getElementById('markdown_view_btn')?.addEventListener('click', () => this.switch_to_markdown_view());
        document.getElementById('convert_to_markdown_btn')?.addEventListener('click', () => this.convert_current_pdf_to_markdown());
        
        // Question input
        const question_input = document.getElementById('question_input');
        if (question_input) {
            question_input.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                    this.submit_question();
                }
            });
        }
    }
    
    init_ipc_listeners() {
        ipcRenderer.on('ollama-stream-chunk', (event, chunk) => {
            const response_display = document.getElementById('ai_response_display');
            if (response_display) {
                response_display.textContent += chunk;
            }
        });
    }
    
    async load_existing_tabs() {
        try {
            const existing_tabs = await ipcRenderer.invoke('get-all-tabs');
            if (existing_tabs && existing_tabs.length > 0) {
                this.render_tabs(existing_tabs);
                const active_tab = await ipcRenderer.invoke('get-active-tab');
                if (active_tab) {
                    this.current_tab_id = active_tab.id;
                    this.render_pdf_content(active_tab);
                }
            }
        } catch (error) {
            console.warn('Could not load existing tabs:', error.message);
        }
    }
    
    async load_pdf_file() {
        try {
            const file_path = await ipcRenderer.invoke('select-pdf-file');
            if (!file_path) return;
            
            this.show_loading_state('Loading PDF...');
            
            const pdf_data = await ipcRenderer.invoke('parse-pdf', file_path);
            if (pdf_data.success) {
                this.current_pdf_data = pdf_data;
                this.current_tab_id = pdf_data.tab_id;
                
                // Cache the tab data locally
                this.tabs.set(pdf_data.tab_id, {
                    id: pdf_data.tab_id,
                    name: pdf_data.tab_name,
                    pdf_data: pdf_data,
                    path: file_path
                });
                
                this.render_pdf_content(this.tabs.get(pdf_data.tab_id));
                this.refresh_tabs();
                this.hide_loading_state();
            } else {
                this.show_error(pdf_data.error);
                this.hide_loading_state();
            }
        } catch (error) {
            this.show_error('Failed to load PDF: ' + error.message);
            this.hide_loading_state();
        }
    }
    
    async render_pdf_content(tab_data) {
        if (!tab_data || !tab_data.pdf_data) return;
        
        const pdf_tabs = document.getElementById('pdf_tabs');
        const pdf_controls = document.getElementById('pdf_controls');
        const no_pdf_state = document.getElementById('no_pdf_state');
        const pdf_content = document.getElementById('pdf_content');
        const pdf_text_display = document.getElementById('pdf_text_display');
        
        // Show PDF interface
        if (pdf_tabs) pdf_tabs.style.display = 'block';
        if (pdf_controls) pdf_controls.style.display = 'block';
        if (no_pdf_state) no_pdf_state.style.display = 'none';
        if (pdf_content) pdf_content.style.display = 'block';
        
        // Render text content
        if (pdf_text_display && tab_data.pdf_data.paragraphs) {
            pdf_text_display.innerHTML = '';
            
            tab_data.pdf_data.paragraphs.forEach((paragraph, index) => {
                const paragraph_div = document.createElement('div');
                paragraph_div.className = 'paragraph';
                paragraph_div.dataset.paragraphId = index;
                
                const sentences = paragraph.text.split(/[.!?]+/).filter(s => s.trim().length > 0);
                sentences.forEach(sentence => {
                    const sentence_span = document.createElement('span');
                    sentence_span.className = 'sentence';
                    sentence_span.textContent = sentence.trim() + '. ';
                    
                    sentence_span.addEventListener('click', (e) => {
                        this.select_text(sentence.trim(), paragraph.text, e.target);
                    });
                    
                    paragraph_div.appendChild(sentence_span);
                });
                
                pdf_text_display.appendChild(paragraph_div);
            });
        }
    }
    
    select_text(selected_text, paragraph_context, element) {
        // Clear previous selections
        document.querySelectorAll('.sentence.selected').forEach(el => {
            el.classList.remove('selected');
        });
        
        // Select current text
        element.classList.add('selected');
        
        this.selected_text = selected_text;
        this.selected_paragraph = paragraph_context;
        
        this.show_question_popup(selected_text, paragraph_context);
    }
    
    show_question_popup(selected_text, paragraph_context) {
        const popup = document.getElementById('question_popup');
        const overlay = document.getElementById('popup_overlay');
        const selected_text_display = document.getElementById('selected_text_display');
        const paragraph_context_display = document.getElementById('paragraph_context_display');
        const question_input = document.getElementById('question_input');
        const ai_response_section = document.getElementById('ai_response_section');
        
        if (selected_text_display) selected_text_display.textContent = selected_text;
        if (paragraph_context_display) paragraph_context_display.textContent = paragraph_context;
        if (question_input) question_input.value = '';
        if (ai_response_section) ai_response_section.style.display = 'none';
        
        if (popup) popup.style.display = 'block';
        if (overlay) overlay.style.display = 'block';
        
        setTimeout(() => {
            if (question_input) question_input.focus();
        }, 100);
    }
    
    close_popup() {
        const popup = document.getElementById('question_popup');
        const overlay = document.getElementById('popup_overlay');
        
        if (popup) popup.style.display = 'none';
        if (overlay) overlay.style.display = 'none';
        
        // Clear AI response
        const ai_response_display = document.getElementById('ai_response_display');
        if (ai_response_display) ai_response_display.textContent = '';
    }
    
    async submit_question() {
        const question_input = document.getElementById('question_input');
        const ai_response_section = document.getElementById('ai_response_section');
        const ai_response_display = document.getElementById('ai_response_display');
        const loading_indicator = document.getElementById('loading_indicator');
        
        if (!question_input || !this.selected_text) return;
        
        const question = question_input.value.trim();
        if (!question) return;
        
        // Show response section and loading
        if (ai_response_section) ai_response_section.style.display = 'block';
        if (loading_indicator) loading_indicator.style.display = 'block';
        if (ai_response_display) ai_response_display.textContent = '';
        
        try {
            const query_data = {
                question: question,
                highlighted_text: this.selected_text,
                paragraph_context: this.selected_paragraph
            };
            
            const result = await ipcRenderer.invoke('query-ollama-stream', query_data);
            
            if (loading_indicator) loading_indicator.style.display = 'none';
            
            if (!result.success) {
                if (ai_response_display) ai_response_display.textContent = `Error: ${result.error}`;
            }
        } catch (error) {
            if (loading_indicator) loading_indicator.style.display = 'none';
            if (ai_response_display) ai_response_display.textContent = `Error: ${error.message}`;
        }
    }
    
    async refresh_tabs() {
        try {
            const tabs = await ipcRenderer.invoke('get-all-tabs');
            this.render_tabs(tabs);
        } catch (error) {
            console.warn('Could not refresh tabs:', error.message);
        }
    }
    
    render_tabs(tabs) {
        const tabs_container = document.getElementById('tabs_container');
        if (!tabs_container) return;
        
        tabs_container.innerHTML = '';
        
        tabs.forEach(tab => {
            const tab_element = document.createElement('div');
            tab_element.className = 'pdf_tab';
            if (tab.id === this.current_tab_id) {
                tab_element.classList.add('active');
            }
            
            tab_element.innerHTML = `
                <span class="tab_name">${tab.display_name}</span>
                <button class="tab_close" data-tab-id="${tab.id}">&times;</button>
            `;
            
            tab_element.addEventListener('click', (e) => {
                if (!e.target.classList.contains('tab_close')) {
                    this.switch_to_tab(tab.id);
                }
            });
            
            const close_btn = tab_element.querySelector('.tab_close');
            close_btn?.addEventListener('click', (e) => {
                e.stopPropagation();
                this.close_tab(tab.id);
            });
            
            tabs_container.appendChild(tab_element);
        });
    }
    
    async switch_to_tab(tab_id) {
        try {
            const tab_data = await ipcRenderer.invoke('switch-tab', tab_id);
            if (tab_data) {
                this.current_tab_id = tab_id;
                this.tabs.set(tab_id, tab_data);
                this.render_pdf_content(tab_data);
                this.refresh_tabs();
            }
        } catch (error) {
            this.show_error('Failed to switch tab: ' + error.message);
        }
    }
    
    async close_tab(tab_id) {
        try {
            await ipcRenderer.invoke('close-tab', tab_id);
            this.tabs.delete(tab_id);
            
            if (this.current_tab_id === tab_id) {
                this.current_tab_id = null;
                this.current_pdf_data = null;
                this.show_no_pdf_state();
            }
            
            this.refresh_tabs();
        } catch (error) {
            this.show_error('Failed to close tab: ' + error.message);
        }
    }
    
    show_no_pdf_state() {
        const pdf_tabs = document.getElementById('pdf_tabs');
        const pdf_controls = document.getElementById('pdf_controls');
        const no_pdf_state = document.getElementById('no_pdf_state');
        const pdf_content = document.getElementById('pdf_content');
        
        if (pdf_tabs) pdf_tabs.style.display = 'none';
        if (pdf_controls) pdf_controls.style.display = 'none';
        if (no_pdf_state) no_pdf_state.style.display = 'block';
        if (pdf_content) pdf_content.style.display = 'none';
    }
    
    async toggle_history_panel() {
        const history_panel = document.getElementById('history_panel');
        if (!history_panel) return;
        
        if (history_panel.style.display === 'none' || !history_panel.style.display) {
            history_panel.style.display = 'block';
            await this.load_conversation_history();
        } else {
            history_panel.style.display = 'none';
        }
    }
    
    close_history_panel() {
        const history_panel = document.getElementById('history_panel');
        if (history_panel) history_panel.style.display = 'none';
    }
    
    async load_conversation_history() {
        try {
            const conversations = await ipcRenderer.invoke('get-recent-conversations', 20);
            const stats = await ipcRenderer.invoke('get-conversation-stats');
            
            this.render_history_stats(stats);
            this.render_conversation_list(conversations);
        } catch (error) {
            console.warn('Could not load conversation history:', error.message);
        }
    }
    
    render_history_stats(stats) {
        const total_sessions = document.getElementById('total_sessions_stat');
        const total_conversations = document.getElementById('total_conversations_stat');
        const unique_pdfs = document.getElementById('unique_pdfs_stat');
        const current_session = document.getElementById('current_session_stat');
        
        if (total_sessions) total_sessions.textContent = stats.total_sessions || 0;
        if (total_conversations) total_conversations.textContent = stats.total_conversations || 0;
        if (unique_pdfs) unique_pdfs.textContent = stats.unique_pdfs || 0;
        if (current_session) current_session.textContent = stats.current_session_conversations || 0;
    }
    
    render_conversation_list(conversations) {
        const conversation_list = document.getElementById('conversation_list');
        if (!conversation_list) return;
        
        if (!conversations || conversations.length === 0) {
            conversation_list.innerHTML = '<p class="no_conversations">No conversations yet. Start by asking questions about PDF text!</p>';
            return;
        }
        
        conversation_list.innerHTML = '';
        
        conversations.forEach(conv => {
            const conv_element = document.createElement('div');
            conv_element.className = 'conversation_item';
            conv_element.innerHTML = `
                <div class="conversation_header">
                    <strong>Q:</strong> ${conv.question}
                </div>
                <div class="conversation_context">
                    <em>Context:</em> "${conv.highlighted_text?.substring(0, 100)}${conv.highlighted_text?.length > 100 ? '...' : ''}"
                </div>
                <div class="conversation_response">
                    <strong>A:</strong> ${conv.response?.substring(0, 200)}${conv.response?.length > 200 ? '...' : ''}
                </div>
                <div class="conversation_meta">
                    ${conv.pdf_name} • ${new Date(conv.timestamp).toLocaleString()}
                </div>
            `;
            conversation_list.appendChild(conv_element);
        });
    }
    
    async export_conversations() {
        try {
            const result = await ipcRenderer.invoke('export-conversations');
            if (result.success) {
                alert(`Conversations exported to: ${result.file_path}`);
            } else {
                this.show_error(result.error);
            }
        } catch (error) {
            this.show_error('Failed to export conversations: ' + error.message);
        }
    }
    
    async refresh_history() {
        await this.load_conversation_history();
    }
    
    switch_view_mode() {
        // Placeholder for view switching
        alert('View switching functionality will be implemented');
    }
    
    switch_to_markdown_view() {
        const current_tab = this.tabs.get(this.current_tab_id);
        if (!current_tab || !current_tab.markdown_content) {
            this.show_error('No markdown content available. Please convert the PDF to markdown first.');
            return;
        }
        
        // Hide text view, show markdown view
        const pdf_content = document.getElementById('pdf_content');
        const pdf_markdown_content = document.getElementById('pdf_markdown_content');
        const pdf_markdown_display = document.getElementById('pdf_markdown_display');
        
        if (pdf_content) pdf_content.style.display = 'none';
        if (pdf_markdown_content) pdf_markdown_content.style.display = 'block';
        
        if (pdf_markdown_display) {
            // Simple markdown rendering - convert basic markdown to HTML
            const html_content = this.convert_markdown_to_html(current_tab.markdown_content);
            pdf_markdown_display.innerHTML = html_content;
        }
        
        // Update view mode button
        const markdown_view_btn = document.getElementById('markdown_view_btn');
        if (markdown_view_btn) {
            markdown_view_btn.textContent = 'Text View';
            markdown_view_btn.onclick = () => this.switch_to_text_view();
        }
    }
    
    async convert_current_pdf_to_markdown() {
        if (!this.current_tab_id) {
            this.show_error('No PDF loaded to convert');
            return;
        }
        
        try {
            const current_tab = this.tabs.get(this.current_tab_id);
            if (!current_tab || !current_tab.path) {
                this.show_error('No PDF path available for conversion');
                return;
            }
            
            this.show_loading_state('Converting PDF to markdown...');
            
            const result = await ipcRenderer.invoke('convert-pdf-to-markdown', current_tab.path);
            
            if (result.success) {
                // Store markdown content in the tab
                current_tab.markdown_content = result.markdown;
                this.tabs.set(this.current_tab_id, current_tab);
                
                // Switch to markdown view automatically
                this.switch_to_markdown_view();
                
                this.show_success_message('PDF converted to markdown successfully!');
            } else {
                this.show_error('Conversion failed: ' + result.error);
            }
            
            this.hide_loading_state();
        } catch (error) {
            this.show_error('Conversion failed: ' + error.message);
            this.hide_loading_state();
        }
    }
    
    show_loading_state(message = 'Loading...') {
        const loading_state = document.getElementById('loading_state');
        if (loading_state) {
            loading_state.textContent = message;
            loading_state.style.display = 'block';
        }
    }
    
    hide_loading_state() {
        const loading_state = document.getElementById('loading_state');
        if (loading_state) loading_state.style.display = 'none';
    }
    
    switch_to_text_view() {
        // Hide markdown view, show text view
        const pdf_content = document.getElementById('pdf_content');
        const pdf_markdown_content = document.getElementById('pdf_markdown_content');
        
        if (pdf_content) pdf_content.style.display = 'block';
        if (pdf_markdown_content) pdf_markdown_content.style.display = 'none';
        
        // Update view mode button
        const markdown_view_btn = document.getElementById('markdown_view_btn');
        if (markdown_view_btn) {
            markdown_view_btn.textContent = 'Markdown View';
            markdown_view_btn.onclick = () => this.switch_to_markdown_view();
        }
    }
    
    convert_markdown_to_html(markdown) {
        // Simple markdown to HTML conversion
        let html = markdown;
        
        // Headers
        html = html.replace(/^### (.*$)/gim, '<h3>$1</h3>');
        html = html.replace(/^## (.*$)/gim, '<h2>$1</h2>');
        html = html.replace(/^# (.*$)/gim, '<h1>$1</h1>');
        
        // Bold
        html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
        
        // Italic
        html = html.replace(/\*(.*?)\*/g, '<em>$1</em>');
        
        // Links
        html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
        
        // Lists
        html = html.replace(/^\- (.*$)/gim, '<li>$1</li>');
        html = html.replace(/(<li>.*<\/li>)/gims, '<ul>$1</ul>');
        
        // Tables (basic)
        const lines = html.split('\n');
        let in_table = false;
        let table_html = '';
        
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            
            if (line.includes('|') && line.trim().startsWith('|')) {
                if (!in_table) {
                    table_html = '<table><tbody>';
                    in_table = true;
                }
                
                const cells = line.split('|').filter(cell => cell.trim());
                if (cells.length > 0) {
                    table_html += '<tr>';
                    cells.forEach(cell => {
                        table_html += `<td>${cell.trim()}</td>`;
                    });
                    table_html += '</tr>';
                }
            } else if (in_table) {
                table_html += '</tbody></table>';
                html = html.replace(/\|[^|]*\|/g, '').replace(/^\s*$(?:\r\n?|\n)/gm, '');
                html += table_html;
                in_table = false;
                table_html = '';
            }
        }
        
        // Code blocks
        html = html.replace(/```[\s\S]*?```/g, (match) => {
            const content = match.replace(/```/g, '');
            return `<pre><code>${content}</code></pre>`;
        });
        
        // Line breaks
        html = html.replace(/\n/g, '<br>');
        
        return html;
    }
    
    show_success_message(message) {
        console.log(message);
        // Could implement a toast notification here
        alert(message);
    }
    
    show_error(message) {
        console.error(message);
        alert(message);
    }
}

// Initialize the application when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    try {
        const viewer = new PDF_AI_Viewer();
        window.viewer = viewer; // Make it accessible for debugging
    } catch (error) {
        console.error('Error initializing PDF_AI_Viewer:', error);
        alert('Failed to initialize PDF AI Viewer: ' + error.message);
    }
});