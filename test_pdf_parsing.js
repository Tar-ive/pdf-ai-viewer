const fs = require('fs');
const pdf_parse = require('pdf-parse');

async function test_pdf_parsing() {
    const pdf_path = '/Users/tarive/Desktop/Starting out with Python (Tony Gaddis) (Z-Library).pdf';
    
    console.log('Testing PDF parsing...');
    
    try {
        // Check file size first
        const stats = fs.statSync(pdf_path);
        const file_size_mb = stats.size / (1024 * 1024);
        console.log(`PDF file size: ${file_size_mb.toFixed(2)}MB`);
        
        console.log('Reading file...');
        const data_buffer = fs.readFileSync(pdf_path);
        
        console.log('Parsing PDF...');
        const pdf_data = await pdf_parse(data_buffer, {
            max: 5 // Just parse first 5 pages for testing
        });
        
        console.log(`✅ PDF parsed successfully:`);
        console.log(`  - Pages: ${pdf_data.numpages}`);
        console.log(`  - Text length: ${pdf_data.text.length} characters`);
        console.log(`  - First 200 characters: "${pdf_data.text.substring(0, 200)}..."`);
        
        // Test paragraph extraction
        const paragraphs = pdf_data.text.split(/\n\s*\n/).filter(p => p.trim().length > 20);
        console.log(`  - Paragraphs found: ${paragraphs.length}`);
        
        if (paragraphs.length > 0) {
            console.log(`  - First paragraph: "${paragraphs[0].substring(0, 100)}..."`);
        }
        
    } catch (error) {
        console.error('❌ PDF parsing failed:', error.message);
        console.error('Full error:', error);
    }
}

test_pdf_parsing();