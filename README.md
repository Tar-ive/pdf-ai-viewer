# PDF AI Viewer

A desktop PDF viewer with integrated local AI capabilities using Ollama. View PDFs exactly as they appear while highlighting text to ask AI questions - completely offline.

## ✨ Features

### **Visual PDF Viewing**
- **True PDF Rendering**: View PDFs exactly as they appear in any PDF reader
- **Original Formatting**: Preserves fonts, images, tables, and layout
- **Page Navigation**: Navigate through pages with Previous/Next buttons
- **Zoom Controls**: Zoom in/out to adjust PDF size for comfortable reading

### **Dual View Modes**
- **Visual Mode**: See PDF pages as rendered images with selectable text overlay
- **Text Mode**: Traditional text-only view for faster browsing
- **One-Click Switching**: Toggle between visual and text modes instantly

### **Smart Text Selection**
- **Invisible Text Layer**: Click on any text while seeing the original PDF layout
- **Sentence-Level Selection**: Precise text selection at sentence granularity
- **Context-Aware**: AI receives both selected text and surrounding paragraph context
- **Visual Feedback**: Selected text highlights with color overlay

### **Local AI Integration**
- **Offline Processing**: Uses Ollama with deepseek-r1:1.5b model - no internet required
- **Context-Aware Responses**: AI understands both highlighted text and paragraph context
- **Streaming Responses**: Real-time AI response streaming for immediate feedback
- **Question Popup**: Clean interface for asking questions about selected content

### **Desktop Application**
- **Native Performance**: Built with Electron for smooth desktop experience
- **Cross-Platform**: Available as DMG installer and ZIP for macOS
- **No Browser Required**: Standalone application

## Prerequisites

1. **Node.js** (version 16 or higher)
2. **Ollama** installed and running
3. **deepseek-r1:1.5b model** installed in Ollama

### Setting up Ollama

1. Install Ollama from [https://ollama.ai](https://ollama.ai)
2. Install the required model:
   ```bash
   ollama pull deepseek-r1:1.5b
   ```
3. Start Ollama service:
   ```bash
   ollama serve
   ```

## Installation

1. Clone or download this project
2. Install dependencies:
   ```bash
   npm install
   ```

## Running the Application

### Development Mode
```bash
npm run dev
```

### Production Mode
```bash
npm start
```

### Building for Distribution
```bash
npm run build
```

## Usage

1. **Start the application** using one of the commands above
2. **Load a PDF** by clicking the "Load PDF" button
3. **Select text** by clicking on any sentence in the PDF
4. **Ask questions** about the selected text in the popup that appears
5. **Get AI responses** streamed in real-time from your local Ollama instance

## How It Works

1. **PDF Parsing**: Uses `pdf-parse` to extract text and identify paragraph boundaries
2. **Text Selection**: Renders paragraphs with clickable sentences for easy selection
3. **Context Management**: When you select text, the system identifies the containing paragraph
4. **AI Query**: Sends both the selected sentence and full paragraph context to Ollama
5. **Response Streaming**: Displays AI responses in real-time as they're generated

## Architecture

- **Electron Main Process**: Handles PDF parsing, file operations, and Ollama API communication
- **Renderer Process**: Manages UI, text selection, and user interactions
- **IPC Communication**: Secure communication between main and renderer processes
- **Local AI**: All AI processing happens locally via Ollama API (port 11434)

## Troubleshooting

### "Ollama connection failed"
- Ensure Ollama is running: `ollama serve`
- Verify the model is installed: `ollama list`
- Check if port 11434 is accessible

### PDF won't load
- Ensure the PDF contains extractable text (not just images)
- Try a different PDF file
- Check the console for detailed error messages

### Dependencies issues
```bash
npm audit fix --force
```

## Technical Stack

- **Electron**: Desktop application framework
- **React**: UI rendering (vanilla JS implementation)
- **pdf-parse**: PDF text extraction
- **axios**: HTTP client for Ollama API
- **Ollama**: Local LLM serving
- **deepseek-r1:1.5b**: Language model for AI responses

## File Structure

```
pdf_ai_viewer/
├── src/
│   ├── main.js              # Electron main process
│   └── renderer/
│       ├── index.html       # Application UI
│       ├── styles.css       # UI styling
│       └── renderer.js      # UI logic and interactions
├── package.json             # Dependencies and scripts
└── README.md               # This file
```

## Contributing

This is a focused implementation built for offline PDF analysis with local AI. Feel free to extend functionality or improve the codebase.