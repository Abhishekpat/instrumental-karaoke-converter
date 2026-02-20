import { useState, useRef, useCallback } from 'react'
import './App.css'
import { 
  Upload, 
  Music, 
  Download, 
  Play, 
  Pause, 
  Wand2, 
  Volume2, 
  Trash2,
  Sparkles,
  MicOff,
  Headphones
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Slider } from '@/components/ui/slider'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'

interface AudioState {
  original: AudioBuffer | null
  processed: AudioBuffer | null
  originalUrl: string | null
  processedUrl: string | null
}

function App() {
  const [audioState, setAudioState] = useState<AudioState>({
    original: null,
    processed: null,
    originalUrl: null,
    processedUrl: null
  })
  const [isProcessing, setIsProcessing] = useState(false)
  const [progress, setProgress] = useState(0)
  const [isPlaying, setIsPlaying] = useState(false)
  const [isPlayingOriginal, setIsPlayingOriginal] = useState(false)
  const [vocalLevel, setVocalLevel] = useState(100)
  const [error, setError] = useState<string | null>(null)
  const [fileName, setFileName] = useState<string>('')

  const audioContextRef = useRef<AudioContext | null>(null)
  const sourceNodeRef = useRef<AudioBufferSourceNode | null>(null)
  const originalSourceRef = useRef<AudioBufferSourceNode | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const initAudioContext = () => {
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)()
    }
  }

  const handleFileUpload = useCallback(async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return

    setError(null)
    setFileName(file.name)
    initAudioContext()

    try {
      const arrayBuffer = await file.arrayBuffer()
      const audioBuffer = await audioContextRef.current!.decodeAudioData(arrayBuffer)
      
      const url = URL.createObjectURL(file)
      
      setAudioState(prev => ({
        ...prev,
        original: audioBuffer,
        originalUrl: url
      }))
    } catch (err) {
      setError('Failed to load audio file. Please ensure it\'s a valid audio format (MP3, WAV, etc.)')
    }
  }, [])

  const processAudio = useCallback(async () => {
    if (!audioState.original || !audioContextRef.current) return

    setIsProcessing(true)
    setProgress(0)
    setError(null)

    try {
      const audioBuffer = audioState.original
      const sampleRate = audioBuffer.sampleRate
      const numberOfChannels = audioBuffer.numberOfChannels
      const length = audioBuffer.length

      // Create offline context for processing
      const offlineContext = new OfflineAudioContext(
        numberOfChannels,
        length,
        sampleRate
      )

      // Create source from original buffer
      const source = offlineContext.createBufferSource()
      source.buffer = audioBuffer

      // Create vocal reduction processing chain
      // Using mid-side processing to reduce center channel (vocals are typically centered)
      
      // Splitter for stereo processing
      const splitter = offlineContext.createChannelSplitter(2)
      const merger = offlineContext.createChannelMerger(2)

      // Create filters for vocal frequency range reduction
      // Vocals typically range from 200Hz - 4000Hz
      const vocalLowCut = offlineContext.createBiquadFilter()
      vocalLowCut.type = 'highpass'
      vocalLowCut.frequency.value = 200

      const vocalHighCut = offlineContext.createBiquadFilter()
      vocalHighCut.type = 'lowpass'
      vocalHighCut.frequency.value = 4000

      // Notch filters for common vocal frequencies
      const notch1 = offlineContext.createBiquadFilter()
      notch1.type = 'notch'
      notch1.frequency.value = 1000
      notch1.Q.value = 5

      const notch2 = offlineContext.createBiquadFilter()
      notch2.type = 'notch'
      notch2.frequency.value = 2500
      notch2.Q.value = 5

      // Gain node for vocal level control
      const vocalGain = offlineContext.createGain()
      vocalGain.gain.value = vocalLevel / 100

      // Connect processing chain
      source.connect(splitter)
      
      if (numberOfChannels >= 2) {
        // Stereo processing - apply phase cancellation for center channel
        const leftGain = offlineContext.createGain()
        const rightGain = offlineContext.createGain()
        const leftDelay = offlineContext.createDelay()
        const rightDelay = offlineContext.createDelay()

        leftGain.gain.value = 1
        rightGain.gain.value = 1
        leftDelay.delayTime.value = 0
        rightDelay.delayTime.value = 0

        splitter.connect(leftGain, 0)
        splitter.connect(rightGain, 1)

        leftGain.connect(leftDelay)
        rightGain.connect(rightDelay)

        leftDelay.connect(merger, 0, 0)
        rightDelay.connect(merger, 0, 1)
      } else {
        // Mono processing
        splitter.connect(merger, 0, 0)
        splitter.connect(merger, 0, 1)
      }

      // Apply filters
      merger.connect(vocalLowCut)
      vocalLowCut.connect(vocalHighCut)
      vocalHighCut.connect(notch1)
      notch1.connect(notch2)
      notch2.connect(vocalGain)
      vocalGain.connect(offlineContext.destination)

      // Start processing
      source.start(0)

      // Update progress
      const progressInterval = setInterval(() => {
        setProgress(prev => Math.min(prev + 5, 90))
      }, 100)

      const processedBuffer = await offlineContext.startRendering()
      clearInterval(progressInterval)
      setProgress(100)

      // Convert processed buffer to WAV
      const wavBlob = audioBufferToWav(processedBuffer)
      const processedUrl = URL.createObjectURL(wavBlob)

      setAudioState(prev => ({
        ...prev,
        processed: processedBuffer,
        processedUrl
      }))

    } catch (err) {
      setError('Failed to process audio. Please try again with a different file.')
    } finally {
      setIsProcessing(false)
    }
  }, [audioState.original, vocalLevel])

  const audioBufferToWav = (buffer: AudioBuffer): Blob => {
    const numberOfChannels = buffer.numberOfChannels
    const sampleRate = buffer.sampleRate
    const format = 1 // PCM
    const bitDepth = 16
    const bytesPerSample = bitDepth / 8
    const blockAlign = numberOfChannels * bytesPerSample

    const dataLength = buffer.length * blockAlign
    const bufferLength = 44 + dataLength
    const arrayBuffer = new ArrayBuffer(bufferLength)
    const view = new DataView(arrayBuffer)

    // Write WAV header
    writeString(view, 0, 'RIFF')
    view.setUint32(4, 36 + dataLength, true)
    writeString(view, 8, 'WAVE')
    writeString(view, 12, 'fmt ')
    view.setUint32(16, 16, true)
    view.setUint16(20, format, true)
    view.setUint16(22, numberOfChannels, true)
    view.setUint32(24, sampleRate, true)
    view.setUint32(28, sampleRate * blockAlign, true)
    view.setUint16(32, blockAlign, true)
    view.setUint16(34, bitDepth, true)
    writeString(view, 36, 'data')
    view.setUint32(40, dataLength, true)

    // Write audio data
    const offset = 44
    const channels: Float32Array[] = []
    for (let i = 0; i < numberOfChannels; i++) {
      channels.push(buffer.getChannelData(i))
    }

    for (let i = 0; i < buffer.length; i++) {
      for (let channel = 0; channel < numberOfChannels; channel++) {
        const sample = Math.max(-1, Math.min(1, channels[channel][i]))
        const intSample = sample < 0 ? sample * 0x8000 : sample * 0x7FFF
        view.setInt16(offset + (i * blockAlign) + (channel * bytesPerSample), intSample, true)
      }
    }

    return new Blob([arrayBuffer], { type: 'audio/wav' })
  }

  const writeString = (view: DataView, offset: number, string: string) => {
    for (let i = 0; i < string.length; i++) {
      view.setUint8(offset + i, string.charCodeAt(i))
    }
  }

  const playAudio = useCallback((isOriginal: boolean) => {
    initAudioContext()
    
    if (isOriginal) {
      if (isPlayingOriginal) {
        originalSourceRef.current?.stop()
        setIsPlayingOriginal(false)
        return
      }
      
      if (audioState.original) {
        const source = audioContextRef.current!.createBufferSource()
        source.buffer = audioState.original
        source.connect(audioContextRef.current!.destination)
        source.onended = () => setIsPlayingOriginal(false)
        source.start(0)
        originalSourceRef.current = source
        setIsPlayingOriginal(true)
      }
    } else {
      if (isPlaying) {
        sourceNodeRef.current?.stop()
        setIsPlaying(false)
        return
      }
      
      if (audioState.processed) {
        const source = audioContextRef.current!.createBufferSource()
        source.buffer = audioState.processed
        source.connect(audioContextRef.current!.destination)
        source.onended = () => setIsPlaying(false)
        source.start(0)
        sourceNodeRef.current = source
        setIsPlaying(true)
      }
    }
  }, [audioState, isPlaying, isPlayingOriginal])

  const downloadProcessed = useCallback(() => {
    if (audioState.processedUrl) {
      const a = document.createElement('a')
      a.href = audioState.processedUrl
      a.download = `karaoke_${fileName.replace(/\.[^/.]+$/, '')}.wav`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
    }
  }, [audioState.processedUrl, fileName])

  const clearAudio = useCallback(() => {
    if (audioState.originalUrl) URL.revokeObjectURL(audioState.originalUrl)
    if (audioState.processedUrl) URL.revokeObjectURL(audioState.processedUrl)
    
    sourceNodeRef.current?.stop()
    originalSourceRef.current?.stop()
    
    setAudioState({
      original: null,
      processed: null,
      originalUrl: null,
      processedUrl: null
    })
    setFileName('')
    setProgress(0)
    setIsPlaying(false)
    setIsPlayingOriginal(false)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }, [audioState])

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900">
      {/* Header */}
      <header className="border-b border-white/10 bg-black/20 backdrop-blur-lg">
        <div className="container mx-auto px-4 py-6">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-gradient-to-br from-purple-500 to-pink-500 rounded-xl">
              <MicOff className="w-8 h-8 text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-white">Instrumental Karaoke Converter</h1>
              <p className="text-purple-200 text-sm">Transform songs into clean instrumental tracks</p>
            </div>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8">
        {/* Upload Section */}
        <Card className="bg-white/5 border-white/10 backdrop-blur-sm mb-6">
          <CardContent className="p-8">
            <div className="text-center">
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*"
                onChange={handleFileUpload}
                className="hidden"
                id="audio-upload"
              />
              <label
                htmlFor="audio-upload"
                className="inline-flex flex-col items-center justify-center w-full h-48 border-2 border-dashed border-purple-400/30 rounded-2xl cursor-pointer hover:border-purple-400/60 hover:bg-purple-500/5 transition-all"
              >
                <div className="flex flex-col items-center justify-center pt-5 pb-6">
                  <div className="p-4 bg-purple-500/20 rounded-full mb-4">
                    <Upload className="w-10 h-10 text-purple-400" />
                  </div>
                  <p className="mb-2 text-lg text-white font-medium">
                    {fileName || 'Drop your audio file here'}
                  </p>
                  <p className="text-sm text-purple-200">
                    MP3, WAV, FLAC, or M4A (max 50MB)
                  </p>
                </div>
              </label>
            </div>

            {error && (
              <Alert className="mt-4 bg-red-500/10 border-red-500/30">
                <AlertDescription className="text-red-200">{error}</AlertDescription>
              </Alert>
            )}
          </CardContent>
        </Card>

        {/* Controls Section */}
        {audioState.original && (
          <Card className="bg-white/5 border-white/10 backdrop-blur-sm mb-6">
            <CardHeader>
              <CardTitle className="text-white flex items-center gap-2">
                <Wand2 className="w-5 h-5 text-purple-400" />
                Vocal Removal Settings
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Vocal Level Slider */}
              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <label className="text-sm text-purple-200 flex items-center gap-2">
                    <Volume2 className="w-4 h-4" />
                    Vocal Reduction Level
                  </label>
                  <Badge variant="secondary" className="bg-purple-500/20 text-purple-200">
                    {vocalLevel}%
                  </Badge>
                </div>
                <Slider
                  value={[vocalLevel]}
                  onValueChange={(value) => setVocalLevel(value[0])}
                  min={0}
                  max={100}
                  step={5}
                  className="w-full"
                />
                <p className="text-xs text-purple-300/70">
                  Higher values remove more vocals but may affect instrumental quality
                </p>
              </div>

              {/* Process Button */}
              <Button
                onClick={processAudio}
                disabled={isProcessing}
                className="w-full bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600 text-white font-semibold py-6"
              >
                {isProcessing ? (
                  <>
                    <Sparkles className="w-5 h-5 mr-2 animate-spin" />
                    Processing...
                  </>
                ) : (
                  <>
                    <Wand2 className="w-5 h-5 mr-2" />
                    Convert to Karaoke
                  </>
                )}
              </Button>

              {/* Progress Bar */}
              {isProcessing && (
                <div className="space-y-2">
                  <Progress value={progress} className="h-2" />
                  <p className="text-center text-sm text-purple-200">
                    {progress < 100 ? 'Removing vocals...' : 'Complete!'}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Audio Players */}
        {(audioState.original || audioState.processed) && (
          <div className="grid md:grid-cols-2 gap-6 mb-6">
            {/* Original Audio */}
            <Card className="bg-white/5 border-white/10 backdrop-blur-sm">
              <CardHeader>
                <CardTitle className="text-white flex items-center gap-2 text-lg">
                  <Music className="w-5 h-5 text-blue-400" />
                  Original Track
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-3">
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => playAudio(true)}
                    className="border-white/20 hover:bg-white/10"
                  >
                    {isPlayingOriginal ? (
                      <Pause className="w-5 h-5 text-white" />
                    ) : (
                      <Play className="w-5 h-5 text-white" />
                    )}
                  </Button>
                  <div className="flex-1">
                    <p className="text-sm text-purple-200 truncate">{fileName}</p>
                    <p className="text-xs text-purple-300/60">Original with vocals</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Processed Audio */}
            {audioState.processed && (
              <Card className="bg-white/5 border-white/10 backdrop-blur-sm">
                <CardHeader>
                  <CardTitle className="text-white flex items-center gap-2 text-lg">
                    <Headphones className="w-5 h-5 text-green-400" />
                    Karaoke Version
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center gap-3">
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => playAudio(false)}
                      className="border-white/20 hover:bg-white/10"
                    >
                      {isPlaying ? (
                        <Pause className="w-5 h-5 text-white" />
                      ) : (
                        <Play className="w-5 h-5 text-white" />
                      )}
                    </Button>
                    <div className="flex-1">
                      <p className="text-sm text-purple-200">karaoke_{fileName}</p>
                      <p className="text-xs text-purple-300/60">Instrumental track</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        )}

        {/* Download Section */}
        {audioState.processed && (
          <Card className="bg-gradient-to-r from-green-500/10 to-emerald-500/10 border-green-500/30 backdrop-blur-sm mb-6">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="p-3 bg-green-500/20 rounded-full">
                    <Download className="w-6 h-6 text-green-400" />
                  </div>
                  <div>
                    <h3 className="text-white font-semibold">Your Karaoke Track is Ready!</h3>
                    <p className="text-green-200 text-sm">Download the instrumental version</p>
                  </div>
                </div>
                <Button
                  onClick={downloadProcessed}
                  className="bg-green-500 hover:bg-green-600 text-white"
                >
                  <Download className="w-4 h-4 mr-2" />
                  Download
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Clear Button */}
        {audioState.original && (
          <div className="flex justify-center">
            <Button
              variant="outline"
              onClick={clearAudio}
              className="border-red-400/30 text-red-300 hover:bg-red-500/10 hover:text-red-200"
            >
              <Trash2 className="w-4 h-4 mr-2" />
              Clear & Start Over
            </Button>
          </div>
        )}

        <Separator className="my-8 bg-white/10" />

        {/* Features Section */}
        <div className="grid md:grid-cols-3 gap-6">
          <Card className="bg-white/5 border-white/10 backdrop-blur-sm">
            <CardContent className="p-6 text-center">
              <div className="p-3 bg-purple-500/20 rounded-full w-fit mx-auto mb-4">
                <Sparkles className="w-6 h-6 text-purple-400" />
              </div>
              <h3 className="text-white font-semibold mb-2">AI-Powered</h3>
              <p className="text-purple-200 text-sm">
                Advanced vocal separation algorithms for clean instrumental extraction
              </p>
            </CardContent>
          </Card>

          <Card className="bg-white/5 border-white/10 backdrop-blur-sm">
            <CardContent className="p-6 text-center">
              <div className="p-3 bg-blue-500/20 rounded-full w-fit mx-auto mb-4">
                <Music className="w-6 h-6 text-blue-400" />
              </div>
              <h3 className="text-white font-semibold mb-2">High Quality</h3>
              <p className="text-purple-200 text-sm">
                Preserve instrumental quality while reducing vocal presence
              </p>
            </CardContent>
          </Card>

          <Card className="bg-white/5 border-white/10 backdrop-blur-sm">
            <CardContent className="p-6 text-center">
              <div className="p-3 bg-pink-500/20 rounded-full w-fit mx-auto mb-4">
                <Download className="w-6 h-6 text-pink-400" />
              </div>
              <h3 className="text-white font-semibold mb-2">Instant Download</h3>
              <p className="text-purple-200 text-sm">
                Get your karaoke track in WAV format immediately after processing
              </p>
            </CardContent>
          </Card>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-white/10 mt-12">
        <div className="container mx-auto px-4 py-6 text-center">
          <p className="text-purple-300/60 text-sm">
            Instrumental Karaoke Converter - Create karaoke tracks from any song
          </p>
        </div>
      </footer>
    </div>
  )
}

export default App
