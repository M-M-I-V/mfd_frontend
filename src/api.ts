import axios from 'axios'

const API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:8000'

export async function uploadCsv(file: File, threshold: number = 0.6){
    const fd = new FormData()
    fd.append('file', file)
    fd.append('threshold', String(threshold))

    const res = await axios.post(`${API_BASE}/predict`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
    })
    return res.data
}