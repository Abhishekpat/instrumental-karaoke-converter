# Instrumental Karaoke Converter

A browser-based tool that removes vocals from audio files to create clean instrumental/karaoke tracks — all processing happens client-side with zero server uploads.

### [Live Demo](https://2zinfi5b4zfqk.ok.kimi.link)

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-7-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4-06B6D4?logo=tailwindcss&logoColor=white)

---

## Features

- **Vocal Removal** — Uses Web Audio API with phase cancellation, highpass/lowpass filters, and notch filters to isolate and remove center-panned vocals
- **Adjustable Reduction** — Fine-tune the vocal reduction level (0–100%) to balance between vocal suppression and instrumental clarity
- **In-Browser Processing** — All audio processing runs locally in the browser; no files are uploaded to any server
- **Preview & Compare** — Play back both the original and processed tracks side by side before downloading
- **WAV Export** — Download the processed karaoke track as a high-quality WAV file
- **Drag & Drop Upload** — Supports MP3, WAV, FLAC, and M4A audio formats

## Tech Stack

| Layer       | Technology                          |
| ----------- | ----------------------------------- |
| Framework   | React 19 + TypeScript               |
| Build Tool  | Vite 7                              |
| Styling     | Tailwind CSS 3.4 + shadcn/ui        |
| UI Icons    | Lucide React                        |
| Audio       | Web Audio API (OfflineAudioContext)  |

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) v20 or higher
- npm

### Installation

```bash
# Clone the repository
git clone https://github.com/Abhishekpat/instrumental-karaoke-converter.git
cd instrumental-karaoke-converter

# Install dependencies
npm install

# Start the development server
npm run dev
```

The app will be available at `http://localhost:5173`.

### Build for Production

```bash
npm run build
```

The optimized static files will be output to the `dist/` folder.

## How It Works

1. **Upload** an audio file (MP3, WAV, FLAC, or M4A)
2. **Adjust** the vocal reduction slider to your preference
3. **Process** the audio — the app applies a chain of audio filters:
   - Channel splitting for stereo phase cancellation
   - Highpass filter (200 Hz) to preserve bass frequencies
   - Lowpass filter (4000 Hz) to target vocal range
   - Notch filters at 1000 Hz and 2500 Hz for common vocal harmonics
4. **Preview** the result and **download** the instrumental track as WAV

## Project Structure

```
src/
├── App.tsx              # Main application component with audio processing logic
├── main.tsx             # React entry point
├── index.css            # Global styles with Tailwind directives
├── components/ui/       # shadcn/ui component library
├── hooks/               # Custom React hooks
└── lib/                 # Utility functions
```

## License

This project is open source and available under the [MIT License](LICENSE).
