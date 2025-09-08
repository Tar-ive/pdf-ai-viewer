const axios = require('axios');

async function test_ollama_connection() {
    console.log('Testing Ollama connection...');
    
    try {
        // Test if Ollama is running
        const health_check = await axios.get('http://localhost:11434/api/tags', {
            timeout: 5000
        });
        
        console.log('✅ Ollama is running');
        console.log('Available models:', health_check.data.models.map(m => m.name));
        
        // Check if deepseek-r1:1.5b is available
        const has_deepseek = health_check.data.models.some(m => 
            m.name.includes('deepseek-r1:1.5b') || m.name.includes('deepseek-r1')
        );
        
        if (has_deepseek) {
            console.log('✅ deepseek-r1 model is available');
            
            // Test a simple query
            const test_response = await axios.post('http://localhost:11434/api/generate', {
                model: 'deepseek-r1:1.5b',
                prompt: 'Hello, can you respond briefly?',
                stream: false
            }, {
                timeout: 30000
            });
            
            console.log('✅ Test query successful');
            console.log('Response:', test_response.data.response.substring(0, 100) + '...');
        } else {
            console.log('❌ deepseek-r1:1.5b model not found');
            console.log('Please install it with: ollama pull deepseek-r1:1.5b');
        }
        
    } catch (error) {
        console.log('❌ Ollama connection failed');
        console.log('Error:', error.message);
        console.log('\nTo fix this:');
        console.log('1. Install Ollama: https://ollama.ai');
        console.log('2. Start Ollama: ollama serve');
        console.log('3. Install model: ollama pull deepseek-r1:1.5b');
    }
}

test_ollama_connection();