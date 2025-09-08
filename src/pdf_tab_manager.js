class PDF_Tab_Manager {
    constructor() {
        this.tabs = new Map(); // pdf_id -> tab_data
        this.active_tab_id = null;
        this.tab_counter = 0;
        this.max_tabs = 5; // Limit to prevent memory issues
    }
    
    create_tab(pdf_path, pdf_data, markdown_content = null) {
        // Check if PDF is already open
        const existing_tab = this.find_tab_by_path(pdf_path);
        if (existing_tab) {
            this.switch_to_tab(existing_tab.id);
            return existing_tab;
        }
        
        // Check tab limit
        if (this.tabs.size >= this.max_tabs) {
            throw new Error(`Maximum of ${this.max_tabs} PDFs can be open simultaneously`);
        }
        
        const tab_id = `pdf_tab_${++this.tab_counter}`;
        const file_name = require('path').basename(pdf_path);
        
        const tab_data = {
            id: tab_id,
            path: pdf_path,
            name: file_name,
            display_name: this.generate_display_name(file_name),
            pdf_data: pdf_data,
            markdown_content: markdown_content,
            paragraphs: pdf_data.paragraphs || [],
            created_at: Date.now(),
            last_accessed: Date.now(),
            view_mode: 'text', // 'text' or 'markdown'
            scroll_position: 0,
            selected_text: null,
            selected_paragraph: null
        };
        
        this.tabs.set(tab_id, tab_data);
        this.active_tab_id = tab_id;
        
        console.log(`Created new tab: ${tab_data.display_name} (${tab_id})`);
        return tab_data;
    }
    
    find_tab_by_path(pdf_path) {
        for (const tab of this.tabs.values()) {
            if (tab.path === pdf_path) {
                return tab;
            }
        }
        return null;
    }
    
    generate_display_name(file_name) {
        // Remove extension and truncate if too long
        const name_without_ext = file_name.replace(/\.[^/.]+$/, '');
        return name_without_ext.length > 20 ? 
            name_without_ext.substring(0, 17) + '...' : 
            name_without_ext;
    }
    
    switch_to_tab(tab_id) {
        if (!this.tabs.has(tab_id)) {
            throw new Error(`Tab ${tab_id} does not exist`);
        }
        
        // Update last accessed time
        const tab = this.tabs.get(tab_id);
        tab.last_accessed = Date.now();
        
        this.active_tab_id = tab_id;
        console.log(`Switched to tab: ${tab.display_name}`);
        
        return tab;
    }
    
    close_tab(tab_id) {
        if (!this.tabs.has(tab_id)) {
            return false;
        }
        
        const tab = this.tabs.get(tab_id);
        console.log(`Closing tab: ${tab.display_name}`);
        
        this.tabs.delete(tab_id);
        
        // If this was the active tab, switch to another one
        if (this.active_tab_id === tab_id) {
            if (this.tabs.size > 0) {
                // Switch to the most recently accessed tab
                const remaining_tabs = Array.from(this.tabs.values());
                remaining_tabs.sort((a, b) => b.last_accessed - a.last_accessed);
                this.active_tab_id = remaining_tabs[0].id;
            } else {
                this.active_tab_id = null;
            }
        }
        
        return true;
    }
    
    get_active_tab() {
        if (!this.active_tab_id || !this.tabs.has(this.active_tab_id)) {
            return null;
        }
        return this.tabs.get(this.active_tab_id);
    }
    
    get_all_tabs() {
        return Array.from(this.tabs.values()).sort((a, b) => a.created_at - b.created_at);
    }
    
    get_tab_by_id(tab_id) {
        return this.tabs.get(tab_id) || null;
    }
    
    update_tab_data(tab_id, updates) {
        if (!this.tabs.has(tab_id)) {
            return false;
        }
        
        const tab = this.tabs.get(tab_id);
        Object.assign(tab, updates);
        tab.last_accessed = Date.now();
        
        return true;
    }
    
    set_markdown_content(tab_id, markdown_content) {
        return this.update_tab_data(tab_id, { 
            markdown_content: markdown_content 
        });
    }
    
    set_view_mode(tab_id, view_mode) {
        if (!['text', 'markdown'].includes(view_mode)) {
            throw new Error('Invalid view mode. Must be "text" or "markdown"');
        }
        
        return this.update_tab_data(tab_id, { view_mode: view_mode });
    }
    
    save_selection(tab_id, selected_text, selected_paragraph) {
        return this.update_tab_data(tab_id, {
            selected_text: selected_text,
            selected_paragraph: selected_paragraph
        });
    }
    
    save_scroll_position(tab_id, scroll_position) {
        return this.update_tab_data(tab_id, {
            scroll_position: scroll_position
        });
    }
    
    get_tabs_summary() {
        const tabs = this.get_all_tabs();
        return {
            total_tabs: tabs.length,
            active_tab_id: this.active_tab_id,
            active_tab_name: this.get_active_tab()?.display_name || 'None',
            tab_names: tabs.map(tab => tab.display_name),
            memory_usage: this.estimate_memory_usage()
        };
    }
    
    estimate_memory_usage() {
        let total_size = 0;
        
        for (const tab of this.tabs.values()) {
            // Rough estimation
            total_size += (tab.pdf_data?.text?.length || 0);
            total_size += (tab.markdown_content?.length || 0);
            total_size += (tab.paragraphs?.length || 0) * 500; // Estimate per paragraph
        }
        
        return {
            estimated_bytes: total_size,
            estimated_mb: Math.round(total_size / 1024 / 1024 * 100) / 100
        };
    }
    
    close_all_tabs() {
        const closed_count = this.tabs.size;
        this.tabs.clear();
        this.active_tab_id = null;
        
        console.log(`Closed all ${closed_count} tabs`);
        return closed_count;
    }
    
    // Get tabs sorted by last accessed (most recent first)
    get_recently_accessed_tabs() {
        return Array.from(this.tabs.values())
            .sort((a, b) => b.last_accessed - a.last_accessed);
    }
}

module.exports = PDF_Tab_Manager;