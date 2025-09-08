const fs = require('fs');
const path = require('path');
const os = require('os');

class Memory_Manager {
    constructor() {
        this.memory_dir = path.join(os.homedir(), '.pdf_ai_viewer');
        this.conversations_file = path.join(this.memory_dir, 'conversations.json');
        this.traces_file = path.join(this.memory_dir, 'traces.json');
        this.init_storage();
        
        this.current_session = {
            session_id: this.generate_session_id(),
            start_time: Date.now(),
            pdf_file: null,
            conversations: []
        };
    }
    
    init_storage() {
        try {
            // Create directory if it doesn't exist
            if (!fs.existsSync(this.memory_dir)) {
                fs.mkdirSync(this.memory_dir, { recursive: true });
                console.log('Created memory directory:', this.memory_dir);
            }
            
            // Initialize conversations file
            if (!fs.existsSync(this.conversations_file)) {
                fs.writeFileSync(this.conversations_file, JSON.stringify({
                    sessions: [],
                    created_at: Date.now()
                }, null, 2));
            }
            
            // Initialize traces file
            if (!fs.existsSync(this.traces_file)) {
                fs.writeFileSync(this.traces_file, JSON.stringify({
                    traces: [],
                    created_at: Date.now()
                }, null, 2));
            }
            
            console.log('Memory storage initialized');
        } catch (error) {
            console.error('Failed to initialize memory storage:', error);
        }
    }
    
    generate_session_id() {
        return `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }
    
    set_current_pdf(pdf_file_path) {
        this.current_session.pdf_file = {
            path: pdf_file_path,
            name: path.basename(pdf_file_path),
            loaded_at: Date.now()
        };
        this.save_trace('pdf_loaded', { pdf_file: pdf_file_path });
    }
    
    add_conversation(question, selected_text, paragraph_context, ai_response) {
        const conversation = {
            id: this.generate_conversation_id(),
            timestamp: Date.now(),
            question: question,
            selected_text: selected_text,
            paragraph_context: paragraph_context,
            ai_response: ai_response,
            pdf_context: this.current_session.pdf_file ? this.current_session.pdf_file.name : null
        };
        
        this.current_session.conversations.push(conversation);
        this.save_conversation(conversation);
        this.save_trace('question_answered', {
            question: question,
            response_length: ai_response.length,
            pdf_context: conversation.pdf_context
        });
        
        console.log('Conversation saved:', conversation.id);
        return conversation;
    }
    
    generate_conversation_id() {
        return `conv_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
    }
    
    save_conversation(conversation) {
        try {
            // Load existing conversations
            const data = JSON.parse(fs.readFileSync(this.conversations_file, 'utf8'));
            
            // Find or create current session
            let session = data.sessions.find(s => s.session_id === this.current_session.session_id);
            if (!session) {
                session = {
                    session_id: this.current_session.session_id,
                    start_time: this.current_session.start_time,
                    pdf_file: this.current_session.pdf_file,
                    conversations: []
                };
                data.sessions.push(session);
            }
            
            // Add conversation to session
            session.conversations.push(conversation);
            session.last_updated = Date.now();
            
            // Save to file
            fs.writeFileSync(this.conversations_file, JSON.stringify(data, null, 2));
        } catch (error) {
            console.error('Failed to save conversation:', error);
        }
    }
    
    save_trace(event_type, data) {
        try {
            const trace = {
                id: `trace_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
                timestamp: Date.now(),
                session_id: this.current_session.session_id,
                event_type: event_type,
                data: data
            };
            
            // Load existing traces
            const trace_data = JSON.parse(fs.readFileSync(this.traces_file, 'utf8'));
            trace_data.traces.push(trace);
            
            // Keep only last 1000 traces to prevent file from growing too large
            if (trace_data.traces.length > 1000) {
                trace_data.traces = trace_data.traces.slice(-1000);
            }
            
            // Save to file
            fs.writeFileSync(this.traces_file, JSON.stringify(trace_data, null, 2));
        } catch (error) {
            console.error('Failed to save trace:', error);
        }
    }
    
    get_recent_conversations(limit = 10) {
        try {
            const data = JSON.parse(fs.readFileSync(this.conversations_file, 'utf8'));
            const all_conversations = [];
            
            // Collect all conversations from all sessions
            data.sessions.forEach(session => {
                session.conversations.forEach(conv => {
                    conv.session_info = {
                        session_id: session.session_id,
                        pdf_name: session.pdf_file ? session.pdf_file.name : 'Unknown PDF'
                    };
                    all_conversations.push(conv);
                });
            });
            
            // Sort by timestamp (newest first) and limit
            return all_conversations
                .sort((a, b) => b.timestamp - a.timestamp)
                .slice(0, limit);
        } catch (error) {
            console.error('Failed to get recent conversations:', error);
            return [];
        }
    }
    
    get_conversations_for_pdf(pdf_name) {
        try {
            const data = JSON.parse(fs.readFileSync(this.conversations_file, 'utf8'));
            const pdf_conversations = [];
            
            data.sessions.forEach(session => {
                if (session.pdf_file && session.pdf_file.name === pdf_name) {
                    session.conversations.forEach(conv => {
                        conv.session_info = {
                            session_id: session.session_id,
                            pdf_name: session.pdf_file.name
                        };
                        pdf_conversations.push(conv);
                    });
                }
            });
            
            return pdf_conversations.sort((a, b) => a.timestamp - b.timestamp);
        } catch (error) {
            console.error('Failed to get PDF conversations:', error);
            return [];
        }
    }
    
    get_session_stats() {
        try {
            const conv_data = JSON.parse(fs.readFileSync(this.conversations_file, 'utf8'));
            const trace_data = JSON.parse(fs.readFileSync(this.traces_file, 'utf8'));
            
            const total_sessions = conv_data.sessions.length;
            const total_conversations = conv_data.sessions.reduce((sum, s) => sum + s.conversations.length, 0);
            const total_traces = trace_data.traces.length;
            
            const unique_pdfs = new Set(
                conv_data.sessions
                    .filter(s => s.pdf_file)
                    .map(s => s.pdf_file.name)
            ).size;
            
            return {
                total_sessions,
                total_conversations,
                total_traces,
                unique_pdfs,
                current_session_conversations: this.current_session.conversations.length
            };
        } catch (error) {
            console.error('Failed to get session stats:', error);
            return {
                total_sessions: 0,
                total_conversations: 0,
                total_traces: 0,
                unique_pdfs: 0,
                current_session_conversations: 0
            };
        }
    }
    
    export_conversations() {
        try {
            const conv_data = JSON.parse(fs.readFileSync(this.conversations_file, 'utf8'));
            const export_file = path.join(this.memory_dir, `conversations_export_${Date.now()}.json`);
            
            fs.writeFileSync(export_file, JSON.stringify(conv_data, null, 2));
            return export_file;
        } catch (error) {
            console.error('Failed to export conversations:', error);
            return null;
        }
    }
}

module.exports = Memory_Manager;