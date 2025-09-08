const fs = require('fs');
const path = require('path');
const pdf_parse = require('pdf-parse');
const TurndownService = require('turndown');
const { createWorker } = require('tesseract.js');
const pdf2pic = require('pdf2pic');

class PDF_Markdown_Converter {
    constructor() {
        this.turndown_service = new TurndownService({
            headingStyle: 'atx',
            codeBlockStyle: 'fenced',
            bulletListMarker: '-',
            emDelimiter: '*'
        });
        this.ocr_worker = null;
        this.temp_dir = path.join(require('os').tmpdir(), 'pdf_ai_viewer_temp');
        this.ensure_temp_directory();
    }
    
    ensure_temp_directory() {
        if (!fs.existsSync(this.temp_dir)) {
            fs.mkdirSync(this.temp_dir, { recursive: true });
        }
    }
    
    async init_ocr_worker() {
        if (!this.ocr_worker) {
            console.log('Initializing OCR worker...');
            this.ocr_worker = await createWorker('eng');
        }
        return this.ocr_worker;
    }
    
    async convert_pdf_to_markdown(pdf_path) {
        try {
            console.log('Starting PDF to markdown conversion:', pdf_path);
            
            // Parse PDF text content first
            const pdf_buffer = fs.readFileSync(pdf_path);
            const pdf_data = await pdf_parse(pdf_buffer);
            
            console.log(`PDF parsed: ${pdf_data.numpages} pages, ${pdf_data.text.length} characters`);
            
            // Convert text content to markdown structure
            let markdown_content = this.convert_text_to_markdown(pdf_data.text);
            
            // Extract images and tables with OCR if needed
            const enhanced_content = await this.enhance_with_ocr(pdf_path, pdf_data, markdown_content);
            
            return {
                success: true,
                markdown: enhanced_content,
                pages: pdf_data.numpages,
                original_text_length: pdf_data.text.length
            };
            
        } catch (error) {
            console.error('PDF to markdown conversion error:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }
    
    convert_text_to_markdown(text) {
        console.log('Converting text to markdown structure...');
        
        // Split into paragraphs
        const paragraphs = text.split(/\n\s*\n/).filter(p => p.trim().length > 0);
        let markdown = '';
        
        for (let paragraph of paragraphs) {
            paragraph = paragraph.trim();
            
            // Skip very short paragraphs (likely page numbers, headers)
            if (paragraph.length < 10) {
                continue;
            }
            
            // Detect headings (all caps, short lines, etc.)
            if (this.is_likely_heading(paragraph)) {
                const heading_level = this.determine_heading_level(paragraph);
                markdown += `${'#'.repeat(heading_level)} ${paragraph}\n\n`;
            }
            // Detect list items
            else if (this.is_likely_list_item(paragraph)) {
                const lines = paragraph.split('\n');
                for (const line of lines) {
                    if (line.trim()) {
                        markdown += `- ${line.trim()}\n`;
                    }
                }
                markdown += '\n';
            }
            // Detect tables (very basic detection)
            else if (this.is_likely_table(paragraph)) {
                markdown += this.format_as_table(paragraph);
                markdown += '\n\n';
            }
            // Regular paragraph
            else {
                // Clean up paragraph text
                const cleaned = paragraph.replace(/\s+/g, ' ').trim();
                markdown += `${cleaned}\n\n`;
            }
        }
        
        return markdown;
    }
    
    is_likely_heading(text) {
        const line = text.split('\n')[0].trim();
        
        // Check for all caps (but not all numbers)
        const is_all_caps = line === line.toUpperCase() && /[A-Z]/.test(line);
        
        // Check for short lines that might be headings
        const is_short = line.length < 100;
        
        // Check for common heading patterns
        const has_heading_pattern = /^(Chapter|Section|Part|\d+\.|\d+\.\d+)/.test(line);
        
        return (is_all_caps && is_short) || has_heading_pattern;
    }
    
    determine_heading_level(text) {
        const line = text.split('\n')[0].trim();
        
        // Level 1: Chapters, Parts
        if (/^(Chapter|Part|CHAPTER|PART)/.test(line)) return 1;
        
        // Level 2: Sections with numbers
        if (/^\d+\.?\s/.test(line)) return 2;
        
        // Level 3: Sub-sections
        if (/^\d+\.\d+\.?\s/.test(line)) return 3;
        
        // Default to level 2 for other headings
        return 2;
    }
    
    is_likely_list_item(text) {
        const lines = text.split('\n');
        let list_indicators = 0;
        
        for (const line of lines.slice(0, 5)) { // Check first 5 lines
            if (/^\s*[•\-\*\+]\s/.test(line) || /^\s*\d+[\.)]\s/.test(line)) {
                list_indicators++;
            }
        }
        
        return list_indicators >= 2; // At least 2 lines look like list items
    }
    
    is_likely_table(text) {
        const lines = text.split('\n');
        let table_indicators = 0;
        
        for (const line of lines.slice(0, 10)) { // Check first 10 lines
            // Look for multiple spaces, tabs, or common table separators
            if (/\s{3,}|\t|\|/.test(line)) {
                table_indicators++;
            }
        }
        
        return table_indicators >= 3; // Multiple lines suggest tabular data
    }
    
    format_as_table(text) {
        const lines = text.split('\n').filter(line => line.trim());
        
        if (lines.length < 2) {
            return text; // Not enough data for a table
        }
        
        // Try to split lines into columns based on multiple spaces
        const rows = lines.map(line => {
            // Split on 2+ spaces or tabs
            return line.split(/\s{2,}|\t/).map(cell => cell.trim()).filter(cell => cell);
        });
        
        // Find the row with the most columns to determine table width
        const max_columns = Math.max(...rows.map(row => row.length));
        
        if (max_columns < 2) {
            return text; // Not enough columns for a table
        }
        
        // Create markdown table
        let table = '';
        
        // Header row (first row)
        if (rows.length > 0) {
            const header_row = rows[0];
            table += '| ' + header_row.slice(0, max_columns).join(' | ') + ' |\n';
            
            // Separator row
            table += '|' + ' --- |'.repeat(max_columns) + '\n';
            
            // Data rows
            for (let i = 1; i < rows.length; i++) {
                const row = rows[i];
                const padded_row = Array(max_columns).fill('').map((_, idx) => row[idx] || '');
                table += '| ' + padded_row.join(' | ') + ' |\n';
            }
        }
        
        return table;
    }
    
    async enhance_with_ocr(pdf_path, pdf_data, markdown_content) {
        try {
            console.log('Enhancing content with OCR for images and complex tables...');
            
            // For now, skip OCR enhancement if dependencies are missing
            // This prevents the app from crashing due to missing GraphicsMagick/ImageMagick
            console.log('OCR enhancement skipped - dependencies not available');
            console.log('Returning basic markdown conversion');
            
            return markdown_content;
            
        } catch (error) {
            console.error('OCR enhancement error:', error);
            // Return the basic markdown content even if OCR fails
            return markdown_content;
        }
    }
    
    // Deprecated OCR function - keeping for future implementation
    async enhance_with_ocr_full(pdf_path, pdf_data, markdown_content) {
        try {
            console.log('Enhancing content with OCR for images and complex tables...');
            
            // Convert PDF to images for OCR processing
            const convert = pdf2pic.fromPath(pdf_path, {
                density: 100,           // Output resolution
                saveFilename: "page",
                savePath: this.temp_dir,
                format: "png",
                width: 600,
                height: 600
            });
            
            const images = await convert.bulk(-1); // Convert all pages
            console.log(`Generated ${images.length} page images for OCR`);
            
            // Initialize OCR worker if needed
            await this.init_ocr_worker();
            
            let enhanced_content = markdown_content;
            
            // Process each page image with OCR
            for (let i = 0; i < Math.min(images.length, 5); i++) { // Limit to first 5 pages for performance
                const image_path = images[i].path;
                
                console.log(`Processing OCR for page ${i + 1}...`);
                const ocr_result = await this.ocr_worker.recognize(image_path);
                const ocr_text = ocr_result.data.text;
                
                // Look for content that might be missing from the text extraction
                const additional_content = this.find_additional_content(ocr_text, pdf_data.text);
                
                if (additional_content.length > 0) {
                    enhanced_content += `\n\n## OCR Extracted Content (Page ${i + 1})\n\n`;
                    enhanced_content += this.convert_text_to_markdown(additional_content);
                }
                
                // Clean up temporary image
                try {
                    fs.unlinkSync(image_path);
                } catch (cleanup_error) {
                    console.warn('Could not clean up temporary image:', cleanup_error.message);
                }
            }
            
            return enhanced_content;
            
        } catch (error) {
            console.error('OCR enhancement error:', error);
            // Return original content if OCR fails
            return markdown_content;
        }
    }
    
    find_additional_content(ocr_text, original_text) {
        // Simple approach: find text in OCR that's not in original
        const ocr_lines = ocr_text.split('\n').map(line => line.trim()).filter(line => line.length > 10);
        const original_lines = original_text.split('\n').map(line => line.trim());
        
        const additional_lines = [];
        
        for (const ocr_line of ocr_lines) {
            // Check if this line or similar exists in original text
            const exists = original_lines.some(orig_line => 
                this.text_similarity(ocr_line, orig_line) > 0.8
            );
            
            if (!exists && ocr_line.length > 20) { // Only include substantial content
                additional_lines.push(ocr_line);
            }
        }
        
        return additional_lines.join('\n\n');
    }
    
    text_similarity(str1, str2) {
        // Simple Jaccard similarity
        const set1 = new Set(str1.toLowerCase().split(/\s+/));
        const set2 = new Set(str2.toLowerCase().split(/\s+/));
        
        const intersection = new Set([...set1].filter(x => set2.has(x)));
        const union = new Set([...set1, ...set2]);
        
        return intersection.size / union.size;
    }
    
    async cleanup() {
        if (this.ocr_worker) {
            await this.ocr_worker.terminate();
            this.ocr_worker = null;
        }
        
        // Clean up temp directory
        try {
            const files = fs.readdirSync(this.temp_dir);
            for (const file of files) {
                fs.unlinkSync(path.join(this.temp_dir, file));
            }
        } catch (error) {
            console.warn('Cleanup warning:', error.message);
        }
    }
}

module.exports = PDF_Markdown_Converter;