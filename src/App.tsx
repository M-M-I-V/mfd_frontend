import React from 'react'
import Upload from './components/Upload'


export default function App(){
  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-3xl mx-auto bg-white shadow-md rounded p-6">
        <h1 className="text-2xl font-bold mb-4">Machine Failure Detector — Demo</h1>
        <p className="mb-4 text-sm text-gray-600">Upload a CSV of sensor logs (timestamp, temperature, vibration, pressure, rpm) to detect anomalies.</p>
        <Upload />
      </div>
    </div>
  )
}