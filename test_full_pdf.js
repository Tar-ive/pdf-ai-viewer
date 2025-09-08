const fs = require('fs');
const pdf_parse = require('pdf-parse');

async function test_full_pdf() {
    const pdf_path = '/Users/tarive/Desktop/Starting out with Python (Tony Gaddis) (Z-Library).pdf';
    
    console.log('Testing full PDF parsing...');
    
    try {
        console.log('Reading file...');
        const data_buffer = fs.readFileSync(pdf_path);
        
        console.log('Parsing PDF (first 50 pages)...');
        const pdf_data = await pdf_parse(data_buffer, {
            max: 50
        });
        
        console.log(`✅ PDF parsed successfully:`);
        console.log(`  - Pages: ${pdf_data.numpages}`);
        console.log(`  - Text length: ${pdf_data.text.length} characters`);
        
        // Find actual content (skip table of contents)
        const text_sample = pdf_data.text.substring(1000, 2000);
        console.log(`  - Sample text (chars 1000-2000): "${text_sample}"`);
        
        // Test paragraph extraction
        const paragraphs = pdf_data.text.split(/\n\s*\n/).filter(p => p.trim().length > 20);
        console.log(`  - Paragraphs found: ${paragraphs.length}`);
        
        // Show a few paragraph samples
        for (let i = 0; i < Math.min(3, paragraphs.length); i++) {
            console.log(`  - Paragraph ${i + 1}: "${paragraphs[i].substring(0, 150)}..."`);
        }
        
    } catch (error) {
        console.error('❌ PDF parsing failed:', error.message);
    }
}

test_full_pdf();