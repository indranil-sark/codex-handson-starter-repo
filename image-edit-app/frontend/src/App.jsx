import { useEffect, useMemo, useState } from 'react'
import './App.css'

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000').replace(/\/$/, '')

function App() {
  const [selectedFile, setSelectedFile] = useState(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const [prompt, setPrompt] = useState('')
  const [editedImage, setEditedImage] = useState('')
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(false)

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl)
      }
    }
  }, [previewUrl])

  const isReadyToSubmit = useMemo(
    () => Boolean(selectedFile && prompt.trim() && !isLoading),
    [selectedFile, prompt, isLoading],
  )

  const handleFileChange = (event) => {
    const file = event.target.files?.[0]
    if (file) {
      setSelectedFile(file)
      const url = URL.createObjectURL(file)
      setPreviewUrl(url)
    }
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setStatus('')

    if (!selectedFile) {
      setError('Please upload an image first.')
      return
    }

    if (!prompt.trim()) {
      setError('Please enter an edit prompt.')
      return
    }

    const formData = new FormData()
    formData.append('file', selectedFile)
    formData.append('prompt', prompt)

    setIsLoading(true)

    try {
      const response = await fetch(`${API_BASE_URL}/api/edit-image`, {
        method: 'POST',
        body: formData,
      })

      if (!response.ok) {
        let detail = 'Unable to edit image.'
        try {
          const errorData = await response.json()
          detail = errorData.detail || errorData.message || detail
        } catch (parseError) {
          console.error(parseError)
        }
        throw new Error(detail)
      }

      const data = await response.json()
      const urlFromApi = data.edited_image_url
        ? `${API_BASE_URL}${data.edited_image_url}`
        : ''
      const base64Image = data.edited_image_base64
        ? `data:image/png;base64,${data.edited_image_base64}`
        : ''

      setEditedImage(urlFromApi || base64Image)
      setStatus(data.message || 'Image edited successfully.')
    } catch (err) {
      console.error(err)
      setError(err.message)
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="page">
      <header className="hero">
        <div>
          <p className="eyebrow">Image Editor • OpenAI gpt-image-1-mini</p>
          <h1>Transform any upload with a simple prompt.</h1>
          <p className="lede">
            Upload an image, describe the edits you want, and we will generate an
            updated image using OpenAI&apos;s image editing API.
          </p>
        </div>
      </header>

      <main className="workspace">
        <section className="panel">
          <form className="form" onSubmit={handleSubmit}>
            <div className="upload-section">
              <label className="section-title">Upload image</label>
              <label className="upload-area">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="file-input"
                />
                <div className="upload-copy">
                  <p className="upload-heading">Drag &amp; drop or choose a file</p>
                  <p className="upload-subhead">PNG, JPG, or GIF up to 10MB.</p>
                  {selectedFile && <p className="file-name">{selectedFile.name}</p>}
                </div>
              </label>
              {previewUrl && (
                <div className="preview-thumb">
                  <img src={previewUrl} alt="Uploaded preview" />
                </div>
              )}
            </div>

            <div className="prompt-section">
              <label className="section-title" htmlFor="prompt">
                Describe your edit
              </label>
              <textarea
                id="prompt"
                placeholder="e.g., Replace the background with a sunset skyline"
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
              />
            </div>

            <div className="actions">
              <button className="cta" type="submit" disabled={!isReadyToSubmit}>
                {isLoading ? 'Editing...' : 'Generate edit'}
              </button>
              {status && <span className="status success">{status}</span>}
              {error && <span className="status error">{error}</span>}
            </div>
          </form>
        </section>

        <section className="panel">
          <div className="section-title">Edited image</div>
          <div className="output-area">
            {isLoading && <div className="loading">Processing your image...</div>}
            {!isLoading && editedImage && (
              <img className="result-image" src={editedImage} alt="Edited result" />
            )}
            {!isLoading && !editedImage && (
              <div className="placeholder">
                <p>Edited image will appear here.</p>
                <p className="muted">Submit an image with a prompt to begin.</p>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  )
}

export default App
