console.log('=== DEBUG RENDERER STARTING ===');

try {
    const { ipcRenderer } = require('electron');
    console.log('✓ IPC Renderer loaded successfully');
} catch (error) {
    console.error('✗ Failed to load IPC Renderer:', error);
}

// Test basic DOM access
document.addEventListener('DOMContentLoaded', () => {
    console.log('✓ DOM Content Loaded');
    
    // Test element access
    const load_pdf_btn = document.getElementById('load_pdf_btn');
    const toggle_history_btn = document.getElementById('toggle_history_btn');
    
    console.log('Elements found:', {
        load_pdf_btn: !!load_pdf_btn,
        toggle_history_btn: !!toggle_history_btn
    });
    
    if (load_pdf_btn) {
        console.log('✓ Setting up load PDF button listener');
        load_pdf_btn.addEventListener('click', () => {
            console.log('✓ Load PDF button clicked!');
            alert('Button works!');
        });
    } else {
        console.error('✗ Load PDF button not found');
    }
    
    if (toggle_history_btn) {
        console.log('✓ Setting up history button listener');
        toggle_history_btn.addEventListener('click', () => {
            console.log('✓ History button clicked!');
            alert('History button works!');
        });
    } else {
        console.error('✗ History button not found');
    }
    
    console.log('=== DEBUG RENDERER SETUP COMPLETE ===');
});

console.log('=== DEBUG RENDERER SCRIPT END ===');