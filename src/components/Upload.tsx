import React, { useState, useMemo } from 'react'
import { uploadCsv } from '../api'
import {
    Chart as ChartJS,
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    Title,
    Tooltip,
    Legend,
    Filler,
} from 'chart.js'
import { Line } from 'react-chartjs-2'

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend, Filler)

type AnyObject = Record<string, unknown>

type UploadResult =
    | AnyObject
    | AnyObject[]
    | {
          anomalies?: AnyObject[]
          scores?: (AnyObject | number)[]
          data?: AnyObject[]
          [key: string]: unknown
      }

export default function Upload() {
    const [file, setFile] = useState<File | null>(null)
    const [loading, setLoading] = useState(false)
    const [result, setResult] = useState<UploadResult | null>(null)
    const [threshold, setThreshold] = useState(0.6)

    async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
        e.preventDefault()
        if (!file) return alert('Select a CSV file first')
        setLoading(true)

        try {
            const data = await uploadCsv(file, threshold)
            setResult(data)
        } catch (err) {
            console.error(err)
            alert('Upload failed — check backend is running')
        } finally {
            setLoading(false)
        }
    }

    // Try to normalize different backend shapes:
    // - If result has `anomalies` or `scores` keys use them
    // - If result is an array assume rows
    // Each point: { label: string, score: number, ...other }
    const points: AnyObject[] = useMemo(() => {
        if (!result) return []
        // If result.anomalies is an array of items {timestamp, score, ...}
        if (!Array.isArray(result) && result) {
            const anomalies = (result as AnyObject).anomalies
            if (Array.isArray(anomalies)) {
                return anomalies.map((r: AnyObject) => r)
            }
        }
        // If result.scores is array of numbers or objects
        if (!Array.isArray(result) && result && Array.isArray((result as AnyObject).scores)) {
            const scores = (result as AnyObject).scores as unknown[]
            if (typeof scores[0] === 'number') {
                return (scores as number[]).map((s: number, i: number) => ({ index: i, score: s }))
            }
            return scores as AnyObject[]
        }
        // If result is array of rows
        if (Array.isArray(result)) return result
        // If result has rows/data key
        if (!Array.isArray(result) && Array.isArray((result as AnyObject).data)) {
            return (result as AnyObject).data as AnyObject[]
        }
        // Otherwise: try to find a numeric series in the object
        for (const k of Object.keys(result)) {
            if (Array.isArray(result[k])) {
                return result[k]
            }
        }
        return []
    }, [result])

    // choose label and score keys heuristically
    const detected = useMemo(() => {
        if (points.length === 0) return { labelKey: 'index', scoreKey: 'score' }
        const sample = points[0] as AnyObject
        const labelKey =
            ['timestamp', 'time', 'date', 'index', 'id', 'label'].find((k) => k in sample) ||
            Object.keys(sample)[0]
        const scoreKey =
            ['anomaly_score', 'score', 'value', 'probability'].find((k) => k in sample) ||
            Object.keys(sample).find((k) => typeof sample[k] === 'number' && k !== labelKey) ||
            Object.keys(sample)[1] ||
            Object.keys(sample)[0]
        return { labelKey, scoreKey }
    }, [points])

    const chartData = useMemo(() => {
        const labels = points.map((p: AnyObject, i: number) => {
            const val = p[detected.labelKey]
            return val === undefined || val === null ? String(i) : String(val)
        })
        const data = points.map((p: AnyObject) => {
            const v = p[detected.scoreKey]
            return typeof v === 'number' ? v : parseFloat(String(v)) || 0
        })
        return {
            labels,
            datasets: [
                {
                    label: detected.scoreKey,
                    data,
                    fill: true,
                    backgroundColor: 'rgba(59,130,246,0.12)',
                    borderColor: 'rgba(59,130,246,1)',
                    tension: 0.2,
                    pointRadius: 2,
                },
            ],
        }
    }, [points, detected])

    const thresholdLine = useMemo(() => {
        // create an array equal length to dataset for a dashed threshold line
        if (!chartData || !chartData.labels) return undefined
        return {
            labels: chartData.labels,
            datasets: [
                {
                    label: 'Threshold',
                    data: chartData.labels.map(() => threshold),
                    borderDash: [6, 6],
                    pointRadius: 0,
                    borderColor: 'rgba(220,38,38,0.7)',
                },
            ],
        }
    }, [chartData, threshold])

    return (
        <div>
            <form onSubmit={onSubmit} className="space-y-4">
                <input
                    type="file"
                    accept=".csv"
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                        const files = e.currentTarget.files
                        if (!files || files.length === 0) return
                        setFile(files[0])
                    }}
                />
                <div>
                    <label className="mr-2">Threshold (anomaly):</label>
                    <input
                        type="range"
                        min="0"
                        max="2"
                        step="0.01"
                        value={threshold}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                            setThreshold(parseFloat(e.currentTarget.value))
                        }
                    />
                    <span className="ml-2">{threshold}</span>
                </div>
                <button className="px-4 py-2 bg-blue-600 text-white rounded" disabled={loading}>
                    {loading ? 'Analyzing...' : 'Upload and Analyze'}
                </button>
            </form>

            {result && (
                <div className="mt-6 space-y-4">
                    <h2 className="text-xl font-bold mb-2">Analysis Result</h2>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {/* Chart */}
                        <div className="bg-white p-4 rounded shadow">
                            <h3 className="font-semibold mb-2">Score over time</h3>
                            <div style={{ height: 300 }}>
                                <Line
                                    data={{
                                        ...chartData,
                                        datasets: [...chartData.datasets, ...(thresholdLine ? thresholdLine.datasets : [])],
                                    }}
                                    options={{
                                        responsive: true,
                                        maintainAspectRatio: false,
                                        plugins: {
                                            legend: { position: 'top' },
                                            tooltip: { mode: 'index', intersect: false },
                                        },
                                        scales: {
                                            x: { display: true },
                                            y: { display: true },
                                        },
                                    }}
                                />
                            </div>
                        </div>

                        {/* Summary */}
                        <div className="bg-white p-4 rounded shadow">
                            <h3 className="font-semibold mb-2">Summary</h3>
                            <p>
                                <strong>Total points:</strong> {points.length}
                            </p>
                            <p>
                                <strong>Detected score key:</strong> {detected.scoreKey}
                            </p>
                            <p>
                                <strong>Detected label key:</strong> {detected.labelKey}
                            </p>

                            {points.length > 0 && (
                                <>
                                    <h4 className="mt-3 font-semibold">Top anomalies (score &gt;= threshold)</h4>
                                    <div className="max-h-40 overflow-auto">
                                        <table className="min-w-full text-sm">
                                            <thead>
                                                <tr className="text-left">
                                                    <th className="pr-3">Label</th>
                                                    <th className="pr-3">Score</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {points
                                                    .map((p: AnyObject) => ({ label: p[detected.labelKey], score: p[detected.scoreKey], raw: p }))
                                                    .filter((r) =>
                                                        typeof r.score === 'number' ? r.score >= threshold : parseFloat(String(r.score)) >= threshold
                                                    )
                                                    .slice(0, 10)
                                                    .map((r, i: number) => (
                                                        <tr key={i}>
                                                            <td className="pr-3">{String(r.label)}</td>
                                                            <td className="pr-3">{String(r.score)}</td>
                                                        </tr>
                                                    ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </>
                            )}
                        </div>
                    </div>

                    {/* Full table preview */}
                    <div className="bg-white p-4 rounded shadow">
                        <h3 className="font-semibold mb-2">Full Results Table (preview)</h3>
                        {points.length === 0 ? (
                            <p>No tabular data found in result.</p>
                        ) : (
                            <div className="overflow-auto">
                                <table className="min-w-full text-sm border-collapse">
                                    <thead>
                                        <tr>
                                            {Object.keys(points[0]).map((k) => (
                                                <th key={k} className="text-left pr-4">
                                                    {k}
                                                </th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {points.slice(0, 200).map((row: AnyObject, idx: number) => (
                                            <tr key={idx} className="align-top">
                                                {Object.keys(points[0]).map((k) => (
                                                    <td key={k} className="pr-4">
                                                        {String(row[k] ?? '')}
                                                    </td>
                                                ))}
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                                {points.length > 200 && <p className="mt-2 text-xs">Showing first 200 rows</p>}
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    )
}