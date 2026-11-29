import heroImage from './assets/hero.jpg';
import { useState, useEffect, useMemo } from 'react'
import './custom.css'
import {
  Sun, Moon, LayoutDashboard, Factory, ChartNoAxesCombined,
  CloudSun, AlertTriangle, Wrench, Search, FileText, Settings,
  Bell, ArrowUpRight, ArrowDownRight, Zap, Menu, Download,
  RefreshCw, Database, Activity, CheckCircle2, Clock, Gauge, MapPin
} from 'lucide-react'

import { Line } from 'react-chartjs-2'
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
  Filler
} from 'chart.js'

import {
  loadSolarData,
  loadSolarOverview,
  loadSolarPerformance,
  toNumber,
  formatEnergy
} from './solarData'

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
  Filler
)

const navItems = [
  ['Overview', LayoutDashboard],
  ['Solar Atlas', MapPin],
  ['Command Center', Activity],
  ['Solar Plants', Factory],
  ['Inverter Health', Gauge],
  ['Predictive Intelligence', ChartNoAxesCombined],
  ['Performance Analysis', ChartNoAxesCombined],
  ['Weather & Irradiance', CloudSun],
  ['Equipment Alarms', AlertTriangle],
  ['Maintenance', Wrench],
  ['Investigations', Search],
  ['Reports', FileText],
  ['Settings', Settings]
]

const dateRanges = [
  { label: 'All available data', value: 'all' },
  { label: 'Last 7 days', value: '7' },
  { label: 'Last 30 days', value: '30' }
]

const dateOf = value => {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

const dayKey = value => {
  const date = dateOf(value)
  return date ? date.toISOString().slice(0, 10) : ''
}

const formatDate = value => {
  const date = dateOf(value)
  return date
    ? date.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    })
    : '—'
}

const formatNumber = value =>
  Number.isFinite(value)
    ? value.toLocaleString('en-IN', { maximumFractionDigits: 1 })
    : '—'

function downloadCSV(filename, rows) {
  if (!rows.length) return

  const headers = Object.keys(rows[0])
  const escape = value =>
    `"${String(value ?? '').replace(/"/g, '""')}"`

  const csv = [
    headers.map(escape).join(','),
    ...rows.map(row =>
      headers.map(header => escape(row[header])).join(',')
    )
  ].join('\r\n')

  const blob = new Blob([csv], {
    type: 'text/csv;charset=utf-8;'
  })

  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

function buildDailyData(actual, baseline) {
  const days = {}

  actual.forEach(record => {
    const day = dayKey(record.timestamp)
    if (!day) return

    if (!days[day]) {
      days[day] = { actual: 0, baseline: 0 }
    }

    days[day].actual += toNumber(record.actual_energy_kwh) ?? 0
  })

  baseline.forEach(record => {
    const day = dayKey(record.timestamp)
    if (!day) return

    if (!days[day]) {
      days[day] = { actual: 0, baseline: 0 }
    }

    days[day].baseline +=
      toNumber(record.expected_energy_kwh) ?? 0
  })

  return Object.entries(days)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, values]) => ({ date, ...values }))
}

function buildInvestigations(actual, baseline, alarms, tickets) {
  const daily = buildDailyData(actual, baseline)

  const plantByDay = {}

  actual.forEach(record => {
    const day = dayKey(record.timestamp)
    if (!day) return

    const key = `${record.plant_id}|${day}`
    if (!plantByDay[key]) {
      plantByDay[key] = { actual: 0, baseline: 0 }
    }

    plantByDay[key].actual +=
      toNumber(record.actual_energy_kwh) ?? 0
  })

  baseline.forEach(record => {
    const day = dayKey(record.timestamp)
    if (!day) return

    const key = `${record.plant_id}|${day}`
    if (!plantByDay[key]) {
      plantByDay[key] = { actual: 0, baseline: 0 }
    }

    plantByDay[key].baseline +=
      toNumber(record.expected_energy_kwh) ?? 0
  })

  const cases = []

  Object.entries(plantByDay).forEach(([key, values]) => {
    if (values.baseline <= 0) return

    const performance =
      (values.actual / values.baseline) * 100

    if (performance >= 90) return

    const [plantId, day] = key.split('|')

    const relatedAlarms = alarms.filter(alarm =>
      alarm.plant_id === plantId &&
      dayKey(alarm.timestamp) === day
    )

    const relatedTickets = tickets.filter(ticket => {
      if (ticket.plant_id !== plantId) return false

      const opened = dayKey(ticket.opened_at)
      const closed = dayKey(ticket.closed_at)

      return opened <= day && (!closed || closed >= day)
    })

    cases.push({
      case_id: `CASE-${plantId}-${day}`,
      plant_id: plantId,
      date: day,
      actual_kwh: values.actual.toFixed(2),
      expected_kwh: values.baseline.toFixed(2),
      shortfall_pct: (100 - performance).toFixed(1),
      performance_pct: performance.toFixed(1),
      related_alarms: relatedAlarms.length,
      related_tickets: relatedTickets.length,
      evidence:
        relatedAlarms.length || relatedTickets.length
          ? 'Related records found'
          : 'No related records found',
      status: 'Requires review'
    })
  })

  return cases.sort((a, b) => b.date.localeCompare(a.date))
}

function MetricCard({ label, value, change, icon: Icon, positive }) {
  return (
    <article className="stat-card">
      <div className="stat-top">
        <span>{label}</span>
        <div className="stat-icon"><Icon size={18} /></div>
      </div>
      <div className="stat-value">{value}</div>
      <div className={`stat-change ${positive ? 'positive' : 'neutral'}`}>
        {positive
          ? <ArrowUpRight size={15} />
          : <ArrowDownRight size={15} />}
        {change}
      </div>
    </article>
  )
}

function DataTable({ headers, rows, emptyMessage = 'No records available.' }) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>{headers.map(header => <th key={header}>{header}</th>)}</tr>
        </thead>
        <tbody>
          {rows.length ? rows.map((row, index) => (
            <tr key={index}>
              {row.map((cell, cellIndex) => (
                <td key={cellIndex}>{cell ?? '—'}</td>
              ))}
            </tr>
          )) : (
            <tr>
              <td colSpan={headers.length}>{emptyMessage}</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}

export default function App() {
  const [active, setActive] = useState('Overview')
  const [menuOpen, setMenuOpen] = useState(false)
  const [darkMode, setDarkMode] = useState(false)
  const [selectedPlant, setSelectedPlant] = useState('ALL')
  const [selectedCommandInverter, setSelectedCommandInverter] = useState('')
  const [showDemoFaults, setShowDemoFaults] = useState(true)
  const [dateRange, setDateRange] = useState('all')
  const [solarData, setSolarData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const [apiOverview, setApiOverview] = useState(null)
  const [apiPerformance, setApiPerformance] = useState([])
  const [inverterRecords, setInverterRecords] = useState([])
  const [inverterQuality, setInverterQuality] = useState(null)
  const [inverterApiError, setInverterApiError] = useState('')
  const [selectedInvestigationId, setSelectedInvestigationId] = useState('')
  const [apiStatus, setApiStatus] = useState('Checking')
  useEffect(() => {
    let cancelled = false;

    async function checkAPI() {
      try {
        const result = await loadSolarOverview();
        const performanceResult = await loadSolarPerformance();

        if (!cancelled) {
          setApiOverview(result);
          setApiPerformance(performanceResult);
          setApiStatus('Connected');
        }
      } catch (error) {
        console.error('SolarIQ API connection failed:', error);

        if (!cancelled) {
          setApiStatus('Offline');
        }
      }
    }

    checkAPI();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false

    async function loadInverterIntelligence() {
      try {
        const [performanceResponse, qualityResponse] = await Promise.all([
          fetch('http://127.0.0.1:8000/api/inverter-performance'),
          fetch('http://127.0.0.1:8000/api/data-quality')
        ])
        if (!performanceResponse.ok || !qualityResponse.ok) {
          throw new Error('Analytics API returned an error while loading inverter intelligence.')
        }
        const performanceJson = await performanceResponse.json()
        const qualityJson = await qualityResponse.json()
        if (!cancelled) {
          setInverterRecords(Array.isArray(performanceJson.records) ? performanceJson.records : [])
          setInverterQuality(qualityJson)
          setInverterApiError('')
        }
      } catch (err) {
        if (!cancelled) setInverterApiError(err.message || 'Unable to load inverter intelligence.')
      }
    }

    loadInverterIntelligence()
    return () => { cancelled = true }
  }, [reload])

  useEffect(() => {
    document.body.classList.toggle('dark', darkMode)
  }, [darkMode])

  useEffect(() => {
    let cancelled = false

    async function fetchData() {
      setLoading(true)
      setError('')

      try {
        const result = await loadSolarData()
        if (!cancelled) setSolarData(result)
      } catch (err) {
        if (!cancelled) {
          setError(err.message || 'Unable to load SolarIQ datasets.')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    fetchData()

    return () => {
      cancelled = true
    }
  }, [reload])

  const latestTimestamp = useMemo(() => {
    if (!solarData) return null

    const timestamps = solarData.inverterReadings
      .map(row => dateOf(row.timestamp)?.getTime())
      .filter(Number.isFinite)

    return timestamps.length
      ? Math.max(...timestamps)
      : null
  }, [solarData])

  const filtered = useMemo(() => {
    if (!solarData) return null

    const plantFilter = rows =>
      rows.filter(row =>
        selectedPlant === 'ALL' ||
        row.plant_id === selectedPlant
      )

    const withinRange = (rows, field) => {
      let result = plantFilter(rows)

      if (dateRange === 'all' || !latestTimestamp) {
        return result
      }

      const days = Number(dateRange)
      const cutoff = latestTimestamp - days * 24 * 60 * 60 * 1000

      return result.filter(row => {
        const timestamp = dateOf(row[field])?.getTime()
        return Number.isFinite(timestamp) && timestamp >= cutoff
      })
    }

    return {
      plants: plantFilter(solarData.plants),
      inverters: plantFilter(solarData.inverters),
      actual: withinRange(solarData.inverterReadings, 'timestamp'),
      baseline: withinRange(solarData.baselineReadings, 'timestamp'),
      weather: withinRange(solarData.weatherReadings, 'timestamp'),
      alarms: withinRange(solarData.equipmentAlarms, 'timestamp'),
      cleaning: withinRange(solarData.cleaningRecords, 'cleaned_at'),
      maintenance: withinRange(solarData.maintenanceTickets, 'opened_at'),
      scenarios: solarData.dataQualityScenarios
    }
  }, [solarData, selectedPlant, dateRange, latestTimestamp])

  const metrics = useMemo(() => {
    if (!filtered) return null

    const actualEnergy = filtered.actual.reduce(
      (sum, row) =>
        sum + (toNumber(row.actual_energy_kwh) ?? 0),
      0
    )

    const expectedEnergy = filtered.baseline.reduce(
      (sum, row) =>
        sum + (toNumber(row.expected_energy_kwh) ?? 0),
      0
    )

    return {
      actualEnergy,
      expectedEnergy,
      performance: expectedEnergy > 0
        ? actualEnergy / expectedEnergy * 100
        : null,
      shortfall: expectedEnergy - actualEnergy,
      alarms: filtered.alarms.length,
      maintenance: filtered.maintenance.length
    }
  }, [filtered])

  const dailyData = useMemo(() => {
    if (!filtered) return []
    return buildDailyData(filtered.actual, filtered.baseline)
  }, [filtered])

  const investigations = useMemo(() => {
    if (!filtered) return []

    return buildInvestigations(
      filtered.actual,
      filtered.baseline,
      filtered.alarms,
      filtered.maintenance
    )
  }, [filtered])

  const selectedInvestigation = useMemo(() => {
    if (!investigations.length) return null
    return investigations.find(row => row.case_id === selectedInvestigationId) || investigations[0]
  }, [investigations, selectedInvestigationId])



  const plantMetrics = useMemo(() => {
    if (!filtered) return []

    return filtered.plants.map(plant => {
      const actual = filtered.actual
        .filter(row => row.plant_id === plant.plant_id)
        .reduce((sum, row) =>
          sum + (toNumber(row.actual_energy_kwh) ?? 0), 0)

      const baseline = filtered.baseline
        .filter(row => row.plant_id === plant.plant_id)
        .reduce((sum, row) =>
          sum + (toNumber(row.expected_energy_kwh) ?? 0), 0)

      const performance = baseline > 0
        ? actual / baseline * 100
        : null

      return {
        ...plant,
        actual,
        baseline,
        performance
      }
    })
  }, [filtered])

  const missingIntervals = useMemo(() => {
    if (!filtered) return []

    const expectedByPlant = {}

    filtered.baseline.forEach(row => {
      if (!expectedByPlant[row.plant_id]) {
        expectedByPlant[row.plant_id] = new Set()
      }

      expectedByPlant[row.plant_id].add(row.timestamp)
    })

    const actualByInverter = {}

    filtered.actual.forEach(row => {
      if (!actualByInverter[row.inverter_id]) {
        actualByInverter[row.inverter_id] = new Set()
      }

      actualByInverter[row.inverter_id].add(row.timestamp)
    })

    return filtered.inverters.map(inverter => {
      const expected = expectedByPlant[inverter.plant_id] || new Set()
      const received = actualByInverter[inverter.inverter_id] || new Set()

      const missing = [...expected].filter(
        timestamp => !received.has(timestamp)
      )

      return {
        inverter_id: inverter.inverter_id,
        plant_id: inverter.plant_id,
        expected_intervals: expected.size,
        missing_intervals: missing.length,
        examples: missing.slice(0, 3).map(formatDate).join(', ')
      }
    }).filter(row => row.missing_intervals > 0)
  }, [filtered])
  const inverterHealthRows = useMemo(() => {
    const scoped = inverterRecords.filter(row =>
      selectedPlant === 'ALL' || row.plant_id === selectedPlant
    )
    const grouped = new Map()
    scoped.forEach(row => {
      const key = `${row.plant_id}|${row.inverter_id}`
      if (!grouped.has(key)) grouped.set(key, {
        plant_id: row.plant_id,
        inverter_id: row.inverter_id,
        actual: 0,
        expected: 0,
        intervals: 0,
        missing: 0,
        worstPerformance: 100
      })
      const item = grouped.get(key)
      item.actual += Number(row.actual_energy_kwh || 0)
      item.expected += Number(row.expected_energy_kwh || 0)
      item.intervals += 1
      const pct = Number(row.performance_pct)
      if (Number.isFinite(pct)) item.worstPerformance = Math.min(item.worstPerformance, pct)
      if (row.actual_energy_kwh === null || row.actual_energy_kwh === undefined) item.missing += 1
    })
    const missingRows = (inverterQuality?.missing_by_inverter || [])
    return [...grouped.values()].map(item => {
      const quality = missingRows.find(row =>
        row.plant_id === item.plant_id && row.inverter_id === item.inverter_id
      )
      const performance = item.expected > 0 ? item.actual / item.expected * 100 : null
      const missingIntervals = Number(quality?.missing_intervals || item.missing || 0)
      const status = performance === null ? 'No data' :
        performance < 75 ? 'Critical' :
          performance < 90 || missingIntervals > 0 ? 'Attention' : 'Healthy'
      return { ...item, performance, missingIntervals, status }
    }).sort((a, b) => (a.performance ?? 0) - (b.performance ?? 0))
  }, [inverterRecords, inverterQuality, selectedPlant])

  const predictiveInsights = useMemo(() => {
    const history = [...dailyData].sort((a, b) => a.date.localeCompare(b.date))
    const sample = history.slice(-14)
    const values = sample.map(row => Number(row.actual || 0)).filter(Number.isFinite)
    let slope = 0
    let intercept = values.length ? values[0] : 0
    if (values.length >= 2) {
      const xs = values.map((_, index) => index)
      const meanX = xs.reduce((a, b) => a + b, 0) / xs.length
      const meanY = values.reduce((a, b) => a + b, 0) / values.length
      const denominator = xs.reduce((sum, x) => sum + (x - meanX) ** 2, 0)
      slope = denominator ? xs.reduce((sum, x, i) => sum + (x - meanX) * (values[i] - meanY), 0) / denominator : 0
      intercept = meanY - slope * meanX
    }
    const lastDate = history.length ? new Date(`${history[history.length - 1].date}T00:00:00`) : new Date()
    const forecast = Array.from({ length: 7 }, (_, index) => {
      const predicted = Math.max(0, intercept + slope * (values.length + index))
      const date = new Date(lastDate)
      date.setDate(date.getDate() + index + 1)
      return {
        date: date.toISOString().slice(0, 10),
        forecast_kwh: Number(predicted.toFixed(2)),
        method: '14-day linear trend'
      }
    })
    const baselineRows = history.filter(row => Number(row.baseline) > 0)
    const ratios = baselineRows.map(row => Number(row.actual || 0) / Number(row.baseline))
    const mean = ratios.length ? ratios.reduce((a, b) => a + b, 0) / ratios.length : 0
    const variance = ratios.length ? ratios.reduce((sum, value) => sum + (value - mean) ** 2, 0) / ratios.length : 0
    const std = Math.sqrt(variance)
    const anomalies = baselineRows.map(row => {
      const ratio = Number(row.actual || 0) / Number(row.baseline)
      const z = std > 0 ? (ratio - mean) / std : 0
      return { ...row, performance_pct: ratio * 100, deviation_z: z }
    }).filter(row => row.performance_pct < 80 || row.deviation_z < -2)
      .sort((a, b) => a.date.localeCompare(b.date)).slice(-30)
    const maintenanceRisk = inverterHealthRows.map(row => {
      const relatedAlarms = (filtered?.alarms || []).filter(alarm =>
        alarm.inverter_id === row.inverter_id && alarm.plant_id === row.plant_id
      ).length
      let score = 0
      if (row.performance !== null && row.performance < 90) score += 20
      if (row.performance !== null && row.performance < 75) score += 25
      if (row.missingIntervals > 0) score += 20
      score += Math.min(20, relatedAlarms * 5)
      if (row.status === 'Critical') score += 15
      score = Math.min(100, score)
      return {
        ...row,
        relatedAlarms,
        riskScore: score,
        risk: score >= 60 ? 'High' : score >= 30 ? 'Medium' : 'Low'
      }
    }).sort((a, b) => b.riskScore - a.riskScore)
    return {
      forecast,
      anomalies,
      maintenanceRisk,
      forecastTotal: forecast.reduce((sum, row) => sum + row.forecast_kwh, 0),
      anomalyCount: anomalies.length,
      highRisk: maintenanceRisk.filter(row => row.risk === 'High').length
    }
  }, [dailyData, inverterHealthRows, filtered])


  const selectedInvestigationEvidence = useMemo(() => {
    if (!selectedInvestigation || !filtered) return { alarms: [], tickets: [], inverters: [] }
    const plantId = selectedInvestigation.plant_id
    const day = selectedInvestigation.date
    const alarms = filtered.alarms.filter(row =>
      row.plant_id === plantId && dayKey(row.timestamp) === day
    )
    const tickets = filtered.maintenance.filter(row => {
      if (row.plant_id !== plantId) return false
      const opened = dayKey(row.opened_at)
      const closed = dayKey(row.closed_at)
      return opened <= day && (!closed || closed >= day)
    })
    const inverters = inverterHealthRows.filter(row => row.plant_id === plantId)
    return { alarms, tickets, inverters }
  }, [selectedInvestigation, filtered, inverterHealthRows])

  const useApiPerformance =
    apiPerformance.length > 0 &&
    selectedPlant === 'ALL' &&
    dateRange === 'all';

  const chartRows = useMemo(() => {
    if (!useApiPerformance) return dailyData;

    const grouped = {};

    apiPerformance.forEach(row => {
      const date = new Date(row.timestamp);
      const key = [
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, '0'),
        String(date.getDate()).padStart(2, '0')
      ].join('-');

      if (!grouped[key]) {
        grouped[key] = { date: key, actual: 0, baseline: 0 };
      }

      grouped[key].actual += Number(row.actual_energy_kwh || 0);
      grouped[key].baseline += Number(row.expected_energy_kwh || 0);
    });

    return Object.values(grouped).sort(
      (a, b) => a.date.localeCompare(b.date)
    );
  }, [apiPerformance, dailyData, useApiPerformance]);
  const chartData = useMemo(() => ({
    labels: chartRows.map(row => formatDate(row.date)),
    datasets: [
      {
        label: 'Actual generation',
        data: chartRows.map(row => Number(row.actual.toFixed(2))),
        borderColor: '#5B9366',
        backgroundColor: 'rgba(91, 147, 102, 0.12)',
        fill: true,
        tension: 0.35,
        pointRadius: 2
      },
      {
        label: 'Expected baseline',
        data: chartRows.map(row => Number(row.baseline.toFixed(2))),
        borderColor: '#B7CDB5',
        backgroundColor: 'transparent',
        borderDash: [6, 4],
        fill: false,
        tension: 0.35,
        pointRadius: 1
      }
    ]
  }), [chartRows])

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { intersect: false, mode: 'index' },
    plugins: {
      legend: { position: 'bottom' },
      tooltip: {
        callbacks: {
          label: context =>
            `${context.dataset.label}: ${context.parsed.y.toFixed(2)} kWh`
        }
      }
    },
    scales: {
      y: {
        beginAtZero: true,
        title: { display: true, text: 'Energy (kWh)' }
      },
      x: {
        ticks: { maxRotation: 45, autoSkip: true }
      }
    }
  }

  const exportReport = () => {
    const rows = investigations.length
      ? investigations
      : [{
        case_id: 'NO_CASES',
        plant_id: selectedPlant,
        date: '',
        actual_kwh: metrics.actualEnergy.toFixed(2),
        expected_kwh: metrics.expectedEnergy.toFixed(2),
        shortfall_pct: metrics.performance === null
          ? ''
          : (100 - metrics.performance).toFixed(1),
        performance_pct: metrics.performance?.toFixed(1) ?? '',
        related_alarms: metrics.alarms,
        related_tickets: metrics.maintenance,
        evidence: 'Portfolio summary; no detected shortfall cases',
        status: 'Summary'
      }]

    downloadCSV('solariq-investigation-report.csv', rows)
  }

  const changePage = page => {
    setActive(page)
    setMenuOpen(false)
  }

  if (loading) {
    return (
      <div className="app-shell">
        <main className="main-area" style={{ padding: 50 }}>
          <Database size={32} />
          <h2>Loading SolarIQ datasets...</h2>
          <p>Reading your nine CSV files.</p>
        </main>
      </div>
    )
  }

  if (error || !solarData || !filtered || !metrics) {
    return (
      <div className="app-shell">
        <main className="main-area" style={{ padding: 40 }}>
          <AlertTriangle size={32} />
          <h2>SolarIQ data loading failed</h2>
          <p>{error || 'Dataset unavailable.'}</p>
          <p>Check that the CSV files are inside frontend/public/data.</p>
          <button className="date-button" onClick={() => setReload(v => v + 1)}>
            <RefreshCw size={15} /> Retry loading
          </button>
        </main>
      </div>
    )
  }

  const selectedPlantName = selectedPlant === 'ALL'
    ? 'All solar plants'
    : solarData.plants.find(p => p.plant_id === selectedPlant)?.plant_name || selectedPlant
  const useApiOverview =
    apiOverview !== null &&
    selectedPlant === 'ALL' &&
    dateRange === 'all';

  const renderOverview = () => (
    <>
      <section className="hero">
        <img
          src={heroImage}
          alt="Solar farm at golden hour"
          className="hero-image"
        />

        <div className="hero-overlay">
          <div className="hero-content">
            <span className="hero-eyebrow">
              SOLARIQ · INTELLIGENT ENERGY
            </span>

            <h1>Intelligence That Powers Every Ray.</h1>

            <p>
              One unified view of solar performance, operational
              health and data-driven investigations.
            </p>
          </div>
        </div>
      </section>

      <div className="stats-grid">

        <MetricCard
          label="Energy generated"
          value={formatEnergy(
            useApiOverview
              ? apiOverview.energy_generated_kwh
              : metrics.actualEnergy
          )}
          change={
            useApiOverview
              ? 'Live API overview'
              : `${filtered.actual.length.toLocaleString()} readings`
          }
          icon={Zap}
          positive
        />

        <MetricCard
          label="Baseline performance"
          value={
            useApiOverview
              ? `${apiOverview.average_performance_pct.toFixed(1)}%`
              : metrics.performance === null
                ? '—'
                : `${metrics.performance.toFixed(1)}%`
          }
          change={`${formatEnergy(
            useApiOverview
              ? apiOverview.expected_energy_kwh
              : metrics.expectedEnergy
          )} expected`}
          icon={Gauge}
          positive={
            (useApiOverview
              ? apiOverview.average_performance_pct
              : metrics.performance) >= 95
          }
        />

        <MetricCard
          label="Recorded alarms"
          value={String(
            useApiOverview
              ? apiOverview.active_alerts
              : metrics.alarms
          ).padStart(2, '0')}
          change="In selected period"
          icon={AlertTriangle}
        />

        <MetricCard
          label="Investigation cases"
          value={String(
            useApiOverview
              ? apiOverview.open_investigations
              : investigations.length
          ).padStart(2, '0')}
          change="Below 90% of baseline"
          icon={Search}
        />

      </div>

      <div className="dashboard-grid">
        <article className="panel performance-panel">
          <div className="panel-heading">
            <div>
              <h2>Energy performance</h2>
              <p>Actual generation compared with documented baseline</p>
            </div>
            <span className="unit-label">kWh</span>
          </div>

          <div style={{ height: 300, padding: '12px 4px' }}>
            {dailyData.length
              ? <Line data={chartData} options={chartOptions} />
              : <p>No matching generation records for this filter.</p>}
          </div>

          <div className="chart-footnote">
            {useApiPerformance
              ? 'Source: Python Analytics API · Aggregated historical performance'
              : 'Source: Local CSV dataset · Frontend calculations'}
          </div>
        </article>

        <article className="panel plant-panel">
          <div className="panel-heading">
            <div>
              <h2>Plant overview</h2>
              <p>Actual generation and baseline performance</p>
            </div>
            <Factory size={19} />
          </div>

          {plantMetrics.map(plant => {
            const status = plant.performance === null
              ? 'No baseline'
              : plant.performance < 80
                ? 'Alert'
                : plant.performance < 95
                  ? 'Review'
                  : 'Healthy'

            const cls = status === 'Alert'
              ? 'alert'
              : status === 'Review'
                ? 'review'
                : 'healthy'

            return (
              <div className="plant-row" key={plant.plant_id}>
                <div className="plant-symbol"><Sun size={18} /></div>
                <div className="plant-info">
                  <b>{plant.plant_name}</b>
                  <small>
                    {plant.plant_id} · {formatNumber(plant.installed_capacity_kw)} kW
                  </small>
                  <small>
                    {plant.performance === null
                      ? 'Baseline unavailable'
                      : `${plant.performance.toFixed(1)}% of baseline`}
                  </small>
                </div>
                <span className={`plant-status ${cls}`}>{status}</span>
              </div>
            )
          })}
        </article>
      </div>

      <article className="panel investigations-panel">
        <div className="panel-heading">
          <div>
            <h2>Recent investigation cases</h2>
            <p>Daily generation below 90% of baseline</p>
          </div>
          <button className="text-button" onClick={() => changePage('Investigations')}>
            View all <ArrowUpRight size={14} />
          </button>
        </div>

        <DataTable
          headers={['CASE ID', 'PLANT', 'DATE', 'SHORTFALL', 'ALARMS', 'STATUS']}
          rows={investigations.slice(0, 6).map(item => [
            item.case_id,
            item.plant_id,
            formatDate(item.date),
            `${item.shortfall_pct}%`,
            item.related_alarms,
            <span className="case-status review">{item.status}</span>
          ])}
          emptyMessage="No daily shortfall cases detected for the selected filters."
        />
      </article>
    </>
  )

  const renderPage = () => {
    if (active === 'Overview') return renderOverview()

    if (active === 'Solar Atlas') {
      const locations = (solarData?.plants || []).map((plant, index) => {
        const actual = (solarData?.inverterReadings || []).filter(row => row.plant_id === plant.plant_id)
          .reduce((sum, row) => sum + (toNumber(row.actual_energy_kwh) ?? 0), 0)
        const expected = (solarData?.baselineReadings || []).filter(row => row.plant_id === plant.plant_id)
          .reduce((sum, row) => sum + (toNumber(row.expected_energy_kwh) ?? 0), 0)
        const performance = expected > 0 ? actual / expected * 100 : null
        const place = String(plant.location || '').toLowerCase()
        const isNashik = place.includes('nashik')
        const isAurangabad = place.includes('aurangabad') || place.includes('sambhajinagar')
        const fallback = [{ x: 36, y: 43 }, { x: 62, y: 51 }, { x: 48, y: 68 }, { x: 73, y: 36 }]
        const point = isNashik ? { x: 38, y: 38 } : isAurangabad ? { x: 62, y: 49 } : fallback[index % fallback.length]
        return { ...plant, actual, expected, performance, ...point, isApproximate: !isNashik && !isAurangabad }
      })
      const selectedLocation = locations.find(plant => plant.plant_id === selectedPlant) || locations[0]
      const atlasCapacity = locations.reduce((sum, plant) => sum + Number(plant.installed_capacity_kw || 0), 0)
      const atlasOutput = locations.reduce((sum, plant) => sum + Number(plant.actual || 0), 0)
      return (
        <section className="solar-atlas">
          <div className="atlas-header">
            <div>
              <span className="atlas-kicker"><MapPin size={13} /> SOLARIQ / GEOSPATIAL VIEW</span>
              <h1>Solar Atlas<span>.</span></h1>
              <p>Explore your solar fleet by location. Select a site to inspect its capacity and performance.</p>
            </div>
            <div className="atlas-total"><small>FLEET CAPACITY</small><strong>{formatNumber(atlasCapacity)} <em>kW</em></strong><small>{locations.length} mapped sites</small></div>
          </div>
          <div className="atlas-layout">
            <div className="atlas-map-card">
              <div className="atlas-map-top"><div><b>WESTERN INDIA</b><span>Maharashtra · Site overview</span></div><span className="atlas-map-tag"><i /> SITE LOCATIONS</span></div>
              <div className="atlas-map-canvas">
                <svg className="atlas-map-svg" viewBox="0 0 720 510" role="img" aria-label="Stylized schematic map of Maharashtra showing solar plant locations">
                  <defs>
                    <linearGradient id="atlasLand" x1="0" x2="1" y1="0" y2="1"><stop offset="0%" stopColor="#e7efdf" /><stop offset="100%" stopColor="#d4e2cf" /></linearGradient>
                    <pattern id="atlasDots" width="18" height="18" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1" fill="#a9bca4" opacity=".55" /></pattern>
                  </defs>
                  <path d="M95 108 L157 83 219 94 260 70 318 93 369 80 414 112 474 107 513 141 574 153 601 203 579 246 607 287 571 325 557 374 507 392 476 440 425 429 381 463 325 445 284 462 243 430 193 423 171 382 128 364 113 316 80 283 98 237 72 199Z" fill="url(#atlasLand)" stroke="#8da78c" strokeWidth="3" strokeLinejoin="round" />
                  <path d="M95 108 L157 83 219 94 260 70 318 93 369 80 414 112 474 107 513 141 574 153 601 203 579 246 607 287 571 325 557 374 507 392 476 440 425 429 381 463 325 445 284 462 243 430 193 423 171 382 128 364 113 316 80 283 98 237 72 199Z" fill="url(#atlasDots)" opacity=".8" />
                  <path d="M122 265 C205 240 260 276 324 246 S447 214 554 254" fill="none" stroke="#b6a878" strokeWidth="3" strokeDasharray="7 8" opacity=".8" />
                  <path d="M190 125 C245 180 283 209 340 258 S420 337 496 388" fill="none" stroke="#fffdf5" strokeWidth="5" opacity=".9" />
                  <path d="M190 125 C245 180 283 209 340 258 S420 337 496 388" fill="none" stroke="#b5c2ae" strokeWidth="1.4" strokeDasharray="4 7" />
                  <path d="M130 333 Q240 300 336 336 T545 300" fill="none" stroke="#a4c7c5" strokeWidth="5" opacity=".7" />
                  <text x="345" y="174" className="atlas-state-label">MAHARASHTRA</text>
                  <text x="175" y="204" className="atlas-city-label">NASHIK REGION</text>
                  <text x="430" y="305" className="atlas-city-label">MARATHWADA</text>
                  <text x="120" y="460" className="atlas-small-label">SCHEMATIC SITE MAP · NOT TO SCALE</text>
                  {locations.map((plant, index) => (
                    <g key={plant.plant_id} className={`atlas-pin ${selectedLocation?.plant_id === plant.plant_id ? 'active' : ''}`} transform={`translate(${plant.x * 7.2},${plant.y * 5.1})`} onClick={() => setSelectedPlant(plant.plant_id)} role="button" tabIndex="0" aria-label={`Select ${plant.plant_name}`}>
                      <circle r="25" className="atlas-pin-ring" />
                      <circle r="15" className="atlas-pin-core" />
                      <circle r="5" className="atlas-pin-dot" />
                      <text x="0" y="-34" textAnchor="middle" className="atlas-pin-label">{plant.plant_id}</text>
                    </g>
                  ))}
                </svg>
                <div className="atlas-map-legend"><span><i /> Solar plant</span><span><i className="atlas-route-dot" /> Indicative route</span></div>
              </div>
              <div className="atlas-map-foot"><span>LOCATION ACCURACY</span><b>City-level / schematic</b><span>Exact site coordinates are not included in the source dataset.</span></div>
            </div>
            <aside className="atlas-site-list">
              <div className="atlas-list-heading"><div><span className="atlas-kicker">YOUR FLEET</span><h2>Mapped sites</h2></div><span>{locations.length} SITES</span></div>
              {locations.map(plant => (
                <button key={plant.plant_id} type="button" className={`atlas-site-card ${selectedLocation?.plant_id === plant.plant_id ? 'selected' : ''}`} onClick={() => setSelectedPlant(plant.plant_id)}>
                  <span className="atlas-site-icon"><Sun size={17} /></span>
                  <span className="atlas-site-copy"><b>{plant.plant_name}</b><small>{plant.location || 'Location not provided'}</small><small>{formatNumber(plant.installed_capacity_kw)} kW installed</small></span>
                  <span className={`atlas-site-performance ${plant.performance != null && plant.performance < 75 ? 'bad' : plant.performance != null && plant.performance < 90 ? 'warn' : ''}`}>{plant.performance == null ? '—' : `${plant.performance.toFixed(1)}%`}</span>
                </button>
              ))}
              {selectedLocation && <div className="atlas-selected">
                <span className="atlas-kicker">SELECTED PLANT</span>
                <h3>{selectedLocation.plant_name}</h3>
                <p>{selectedLocation.location}</p>
                <div className="atlas-selected-metrics"><div><small>GENERATED</small><b>{formatEnergy(selectedLocation.actual)}</b></div><div><small>PERFORMANCE</small><b>{selectedLocation.performance == null ? '—' : `${selectedLocation.performance.toFixed(1)}%`}</b></div></div>
                <button type="button" onClick={() => changePage('Performance Analysis')}>Open plant analytics <ArrowUpRight size={14} /></button>
              </div>}
              <button type="button" className="atlas-reset" onClick={() => setSelectedPlant('ALL')}>Show entire fleet <ArrowUpRight size={13} /></button>
            </aside>
          </div>
          <p className="atlas-note">This is an interactive schematic location view based on city names in the supplied plant dataset. Markers are approximate, not GPS coordinates or a navigational map.</p>
        </section>
      )
    }

    if (active === 'Command Center') {
      const demoPlantId = selectedPlant !== 'ALL' ? selectedPlant : (filtered?.plants?.[0]?.plant_id || 'DEMO-PLANT')
      const demoFaults = [
        { plant_id: demoPlantId, inverter_id: 'DEMO-INV-01', actual: 420, expected: 1000, performance: 42, missingIntervals: 8, status: 'Critical', isDemo: true, riskNote: 'Severe generation drop · repeated missing intervals' },
        { plant_id: demoPlantId, inverter_id: 'DEMO-INV-02', actual: 680, expected: 1000, performance: 68, missingIntervals: 3, status: 'Critical', isDemo: true, riskNote: 'Low output · data gaps detected' },
        { plant_id: demoPlantId, inverter_id: 'DEMO-INV-03', actual: 835, expected: 1000, performance: 83.5, missingIntervals: 1, status: 'Attention', isDemo: true, riskNote: 'Below expected generation · monitor closely' }
      ]
      const commandNodes = [
        ...inverterHealthRows,
        ...(showDemoFaults ? demoFaults : [])
      ]
      const healthy = commandNodes.filter(row => row.status === 'Healthy').length
      const attention = commandNodes.filter(row => row.status === 'Attention').length
      const critical = commandNodes.filter(row => row.status === 'Critical').length
      const selectedNode = commandNodes.find(row => row.inverter_id === selectedCommandInverter) || (showDemoFaults ? demoFaults[0] : commandNodes[0])
      const capacity = (filtered?.plants || []).reduce((sum, plant) => sum + Number(plant.installed_capacity_kw || 0), 0)
      const actualNow = metrics?.actualEnergy || 0
      const statusClass = status => status === 'Healthy' ? 'healthy' : status === 'Critical' ? 'critical' : 'attention'
      return (
        <section className="command-center">
          <div className="command-hero">
            <div className="command-hero-top">
              <div>
                <span className="command-eyebrow"><span className="command-live-dot" /> SOLARIQ / GRID OPERATIONS</span>
                <h1>See the energy.<br /><em>Own the moment.</em></h1>
                <p>A control-room view of your solar fleet, inverter health and generation intelligence.</p>
              </div>
              <div className="command-orbit" aria-hidden="true">
                <div className="orbit orbit-one"></div><div className="orbit orbit-two"></div>
                <div className="orbit-core"><Sun size={38} /><span> SOLAR<br />IQ</span></div>
                <i className="orbit-spark spark-one"></i><i className="orbit-spark spark-two"></i><i className="orbit-spark spark-three"></i>
              </div>
            </div>
            <div className="command-hero-stats">
              <div><small>FLEET CAPACITY</small><strong>{formatNumber(capacity)} <span>kW</span></strong></div>
              <div><small>ENERGY GENERATED</small><strong>{formatEnergy(actualNow)}</strong></div>
              <div><small>FLEET PERFORMANCE</small><strong>{metrics?.performance == null ? '—' : `${metrics.performance.toFixed(1)}%`}</strong></div>
              <div><small>ACTIVE ATTENTION</small><strong>{attention + critical} <span>units</span></strong></div>
            </div>
            <div className="command-hero-foot"><span>◉ HISTORICAL DATA MONITOR</span><span className="demo-state-label">{showDemoFaults ? "DEMO FAULTS ON · SIMULATED" : "DEMO FAULTS OFF · SOURCE DATA ONLY"}</span><span>Scope: {selectedPlant === 'ALL' ? 'All solar plants' : selectedPlant}</span></div>
          </div>

          <div className="command-section-head">
            <div><span className="command-kicker">FLEET TOPOLOGY</span><h2>Inverter field</h2><p>Select a node to inspect its operating profile.</p></div>
            <div className="command-tools"><button type="button" className={`demo-toggle ${showDemoFaults ? "is-on" : ""}`} onClick={() => setShowDemoFaults(value => !value)}>{showDemoFaults ? "Hide demo faults" : "Show demo faults"}</button><div className="command-legend"><span><i className="legend-dot healthy"></i> Healthy {healthy}</span><span><i className="legend-dot attention"></i> Attention {attention}</span><span><i className="legend-dot critical"></i> Critical {critical}</span></div></div>
          </div>

          <div className="command-field">
            <div className="field-sunwash"></div>
            <div className="field-grid-lines"></div>
            <div className="field-label"><Sun size={14} /> SOLAR ARRAY / INVERTER NETWORK</div>
            <div className="inverter-node-grid">
              {commandNodes.slice(0, 36).map((row, index) => (
                <button type="button" key={`${row.plant_id}-${row.inverter_id}`} onClick={() => setSelectedCommandInverter(row.inverter_id)} className={`inverter-node ${statusClass(row.status)} ${selectedNode?.inverter_id === row.inverter_id ? 'selected' : ''}`}>
                  <span className="node-pulse"></span><span className="node-id">{row.inverter_id}</span>
                  <strong>{row.performance == null ? '—' : `${row.performance.toFixed(0)}%`}</strong>
                  <small>{row.status}</small>
                </button>
              ))}
              {!inverterHealthRows.length && <p className="command-empty">No inverter telemetry is available for this plant selection.</p>}
            </div>
            <div className="field-bottom"><span>● NETWORK NODES: {commandNodes.length}</span><span>Showing up to 36 inverter nodes</span></div>
          </div>

          <div className="command-detail-grid">
            <article className="command-detail-card command-selected-card">
              <span className="command-kicker">SELECTED ASSET {selectedNode?.isDemo ? "· SIMULATED FAULT" : "· HISTORICAL RECORD"}</span>
              {selectedNode ? <>
                <div className="selected-asset-title"><div className={`asset-icon ${statusClass(selectedNode.status)}`}><Zap size={22} /></div><div><h3>{selectedNode.inverter_id}</h3><p>{selectedNode.plant_id} · {selectedNode.status}{selectedNode.isDemo ? " · DEMO SCENARIO" : ""}</p></div></div>
                <div className="asset-performance"><strong>{selectedNode.performance == null ? '—' : `${selectedNode.performance.toFixed(1)}%`}</strong><span>of expected generation</span></div>
                <div className="asset-meter"><span style={{ width: `${Math.max(0, Math.min(100, selectedNode.performance || 0))}%` }}></span></div>
                <div className="asset-mini-stats"><div><small>ACTUAL</small><b>{formatEnergy(selectedNode.actual)}</b></div><div><small>EXPECTED</small><b>{formatEnergy(selectedNode.expected)}</b></div><div><small>MISSING</small><b>{selectedNode.missingIntervals}</b></div></div>
                {selectedNode.isDemo && <p className="demo-risk-note">{selectedNode.riskNote}. Values are illustrative and do not alter your CSV dataset.</p>}
              </> : <p className="command-empty">Select an inverter node to inspect details.</p>}
            </article>
            <article className="command-detail-card fleet-insight-card">
              <span className="command-kicker">FLEET PULSE</span>
              <h3>{critical ? 'Attention needed in your fleet.' : attention ? 'A few assets need a closer look.' : 'Your fleet is looking steady.'}</h3>
              <p>{critical} critical · {attention} attention · {healthy} healthy inverter assets in the selected scope. Use the inverter health and investigation pages for deeper diagnostics.</p>
              <button type="button" className="command-action" onClick={() => changePage('Inverter Health')}>Explore inverter health <ArrowUpRight size={15} /></button>
            </article>
          </div>
          <p className="command-disclaimer">Historical nodes reflect your CSV-derived analytics. Three additional fault examples can be shown as clearly labelled simulated demo scenarios; they do not modify source data or represent actual plant faults. This is not a live SCADA connection.</p>
        </section>
      )
    }

    if (active === 'Inverter Health') {
      const healthyCount = inverterHealthRows.filter(row => row.status === 'Healthy').length
      const attentionCount = inverterHealthRows.filter(row => row.status === 'Attention').length
      const criticalCount = inverterHealthRows.filter(row => row.status === 'Critical').length
      const totalLoss = inverterHealthRows.reduce((sum, row) => sum + Math.max(0, row.expected - row.actual), 0)
      return (
        <>
          <div className="stats-grid">
            <MetricCard label="Monitored inverters" value={inverterHealthRows.length.toLocaleString('en-IN')} change="Across selected plants" icon={Gauge} positive />
            <MetricCard label="Healthy" value={healthyCount.toLocaleString('en-IN')} change="Performance ≥ 90%" icon={CheckCircle2} positive />
            <MetricCard label="Needs attention" value={attentionCount.toLocaleString('en-IN')} change="Below target or missing data" icon={AlertTriangle} positive={false} />
            <MetricCard label="Critical" value={criticalCount.toLocaleString('en-IN')} change="Performance below 75%" icon={AlertTriangle} positive={false} />
          </div>
          <article className="panel">
            <div className="panel-heading">
              <div><h2>Inverter health overview</h2><p>Aggregated actual versus capacity-weighted expected energy from the Python analytics engine</p></div>
              <span className="case-status">{apiStatus === 'Connected' ? 'Analytics connected' : 'Analytics data'}</span>
            </div>
            {inverterApiError && <p role="alert" style={{ color: '#b45309' }}>{inverterApiError}</p>}
            <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', margin: '12px 0 18px', color: 'var(--color-text-secondary)', fontSize: 13 }}>
              <span><strong style={{ color: 'var(--color-text-primary)' }}>{formatEnergy(totalLoss)}</strong> estimated positive energy shortfall</span>
              <span><strong style={{ color: 'var(--color-text-primary)' }}>{Number(inverterQuality?.missing_intervals || 0).toLocaleString('en-IN')}</strong> missing intervals across all plants</span>
              <span><strong style={{ color: 'var(--color-text-primary)' }}>{Number(inverterQuality?.invalid_readings || 0).toLocaleString('en-IN')}</strong> invalid readings</span>
            </div>
            <DataTable
              headers={['PLANT', 'INVERTER', 'ACTUAL ENERGY', 'EXPECTED ENERGY', 'PERFORMANCE', 'MISSING INTERVALS', 'HEALTH']}
              rows={inverterHealthRows.map(row => [
                row.plant_id,
                row.inverter_id,
                formatEnergy(row.actual),
                formatEnergy(row.expected),
                row.performance === null ? '—' : `${row.performance.toFixed(1)}%`,
                row.missingIntervals.toLocaleString('en-IN'),
                <span className={`case-status ${row.status === 'Healthy' ? 'resolved' : 'review'}`}>{row.status}</span>
              ])}
              emptyMessage="No inverter analytics are available for the selected plant."
            />
          </article>
          <article className="panel">
            <div className="panel-heading"><div><h2>How health is classified</h2><p>Transparent operational thresholds</p></div></div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 12 }}>
              <div className="glass" style={{ padding: 16 }}><strong>Healthy</strong><p>Performance at or above 90%, with no missing intervals.</p></div>
              <div className="glass" style={{ padding: 16 }}><strong>Attention</strong><p>Performance from 75% to below 90%, or missing intervals.</p></div>
              <div className="glass" style={{ padding: 16 }}><strong>Critical</strong><p>Performance below 75%.</p></div>
            </div>
          </article>
        </>
      )
    }

    if (active === 'Solar Plants') {
      return (
        <article className="panel">
          <div className="panel-heading">
            <div><h2>Solar plant portfolio</h2><p>Plant information loaded from plants.csv</p></div>
          </div>
          <DataTable
            headers={['PLANT ID', 'PLANT NAME', 'LOCATION', 'CAPACITY', 'ACTUAL ENERGY', 'PERFORMANCE']}
            rows={plantMetrics.map(plant => [
              plant.plant_id,
              plant.plant_name,
              plant.location,
              `${formatNumber(plant.installed_capacity_kw)} kW`,
              formatEnergy(plant.actual),
              plant.performance === null ? '—' : `${plant.performance.toFixed(1)}%`
            ])}
          />
        </article>
      )
    }

    if (active === 'Performance Analysis') {
      return (
        <>
          <article className="panel">
            <div className="panel-heading">
              <div><h2>Generation performance</h2><p>Daily actual versus expected energy</p></div>
            </div>
            <div style={{ height: 350, padding: 16 }}>
              <Line data={chartData} options={chartOptions} />
            </div>
          </article>
          <article className="panel">
            <div className="panel-heading"><h2>Daily energy breakdown</h2></div>
            <DataTable
              headers={['DATE', 'ACTUAL (kWh)', 'BASELINE (kWh)', 'PERFORMANCE']}
              rows={dailyData.map(row => [
                formatDate(row.date),
                formatNumber(row.actual),
                formatNumber(row.baseline),
                row.baseline > 0
                  ? `${(row.actual / row.baseline * 100).toFixed(1)}%`
                  : '—'
              ])}
            />
          </article>
        </>
      )
    }

    if (active === 'Weather & Irradiance') {
      const weatherByDay = {}
      filtered.weather.forEach(row => {
        const day = dayKey(row.timestamp)
        if (!day) return

        if (!weatherByDay[day]) {
          weatherByDay[day] = { irradiance: 0, temperature: 0, cloud: 0, count: 0 }
        }

        const item = weatherByDay[day]
        item.irradiance += toNumber(row.irradiance_w_m2) ?? 0
        item.temperature += toNumber(row.temperature_c) ?? 0
        item.cloud += toNumber(row.cloud_cover_pct) ?? 0
        item.count++
      })

      const weatherRows = Object.entries(weatherByDay)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([day, item]) => [
          formatDate(day),
          formatNumber(item.irradiance / item.count),
          `${(item.temperature / item.count).toFixed(1)} °C`,
          `${(item.cloud / item.count).toFixed(1)}%`
        ])

      return (
        <article className="panel">
          <div className="panel-heading">
            <div><h2>Weather and irradiance observations</h2><p>Daily averages calculated from weather_readings.csv</p></div>
          </div>
          <DataTable
            headers={['DATE', 'AVG IRRADIANCE (W/m²)', 'AVG TEMPERATURE', 'AVG CLOUD COVER']}
            rows={weatherRows}
          />
        </article>
      )
    }

    if (active === 'Equipment Alarms') {
      return (
        <article className="panel">
          <div className="panel-heading">
            <div><h2>Equipment alarms</h2><p>{filtered.alarms.length} recorded alarm events</p></div>
          </div>
          <DataTable
            headers={['ALARM ID', 'TIMESTAMP', 'PLANT', 'INVERTER', 'ALARM CODE', 'SEVERITY', 'DESCRIPTION']}
            rows={filtered.alarms.map(row => [
              row.alarm_id,
              formatDate(row.timestamp),
              row.plant_id,
              row.inverter_id,
              row.alarm_code,
              row.severity,
              row.description
            ])}
          />
        </article>
      )
    }

    if (active === 'Maintenance') {
      return (
        <article className="panel">
          <div className="panel-heading">
            <div><h2>Maintenance records</h2><p>Maintenance tickets and service history</p></div>
          </div>
          <DataTable
            headers={['TICKET', 'PLANT', 'INVERTER', 'OPENED', 'ISSUE', 'PRIORITY', 'STATUS']}
            rows={filtered.maintenance.map(row => [
              row.ticket_id,
              row.plant_id,
              row.inverter_id,
              formatDate(row.opened_at),
              row.issue,
              row.priority,
              row.status
            ])}
          />
          <div className="panel-heading" style={{ marginTop: 24 }}>
            <div><h2>Cleaning records</h2><p>Cleaning history from cleaning_records.csv</p></div>
          </div>
          <DataTable
            headers={['CLEANING ID', 'PLANT', 'DATE', 'TYPE', 'NOTES']}
            rows={filtered.cleaning.map(row => [
              row.cleaning_id,
              row.plant_id,
              formatDate(row.cleaned_at),
              row.cleaning_type,
              row.notes
            ])}
          />
        </article>
      )
    }

    if (active === 'Investigations') {
      const caseRows = investigations.map(row => [
        row.case_id,
        row.plant_id,
        formatDate(row.date),
        `${row.actual_kwh} kWh`,
        `${row.expected_kwh} kWh`,
        `${row.shortfall_pct}%`,
        row.related_alarms,
        row.related_tickets,
        <button className="text-button" onClick={() => setSelectedInvestigationId(row.case_id)}>Inspect <ArrowUpRight size={14} /></button>
      ])
      const evidenceRows = [
        ...selectedInvestigationEvidence.alarms.map(row => [
          'Alarm',
          row.alarm_id || row.event_id || 'Alarm record',
          row.timestamp ? new Date(row.timestamp).toLocaleString('en-IN') : '—',
          row.alarm_type || row.alarm_code || row.description || 'Alarm logged',
          row.severity || 'Unspecified'
        ]),
        ...selectedInvestigationEvidence.tickets.map(row => [
          'Maintenance',
          row.ticket_id || row.maintenance_id || 'Maintenance record',
          row.opened_at ? formatDate(row.opened_at) : '—',
          row.issue_type || row.description || row.work_type || 'Maintenance ticket',
          row.status || 'Unspecified'
        ])
      ]
      return (
        <>
          <div className="stats-grid">
            <MetricCard label="Review cases" value={investigations.length} change="Daily performance below 90%" icon={Search} positive={false} />
            <MetricCard label="Related alarms" value={investigations.reduce((sum, row) => sum + Number(row.related_alarms || 0), 0)} change="Across listed cases" icon={AlertTriangle} positive={false} />
            <MetricCard label="Maintenance links" value={investigations.reduce((sum, row) => sum + Number(row.related_tickets || 0), 0)} change="Tickets active on case dates" icon={Wrench} positive />
            <MetricCard label="Inverters in selected plant" value={selectedInvestigationEvidence.inverters.length} change={selectedInvestigation?.plant_id || 'Select a case'} icon={Gauge} positive />
          </div>
          <article className="panel">
            <div className="panel-heading">
              <div><h2>Underperformance investigations</h2><p>Daily generation below 90% of baseline. Select a case to inspect associated evidence.</p></div>
              <button className="date-button" onClick={exportReport}><Download size={15} /> Export cases</button>
            </div>
            <DataTable
              headers={['CASE ID', 'PLANT', 'DATE', 'ACTUAL', 'EXPECTED', 'SHORTFALL', 'ALARMS', 'TICKETS', 'ACTION']}
              rows={caseRows}
              emptyMessage="No daily shortfall cases detected for the selected filters."
            />
          </article>

          {selectedInvestigation && (
            <article className="panel">
              <div className="panel-heading">
                <div><h2>Case investigation · {selectedInvestigation.case_id}</h2><p>{selectedInvestigation.plant_id} · {formatDate(selectedInvestigation.date)} · Evidence for operational review</p></div>
                <span className="case-status review">Requires review</span>
              </div>
              <div className="stats-grid">
                <MetricCard label="Actual generation" value={`${selectedInvestigation.actual_kwh} kWh`} change="Observed energy" icon={Zap} positive />
                <MetricCard label="Expected generation" value={`${selectedInvestigation.expected_kwh} kWh`} change="Baseline energy" icon={Activity} positive />
                <MetricCard label="Energy shortfall" value={`${selectedInvestigation.shortfall_pct}%`} change="Below expected baseline" icon={ArrowDownRight} positive={false} />
                <MetricCard label="Performance" value={`${selectedInvestigation.performance_pct}%`} change="Actual ÷ expected" icon={Gauge} positive={Number(selectedInvestigation.performance_pct) >= 90} />
              </div>
              <div className="panel-heading" style={{ marginTop: 18 }}><div><h3>Associated evidence</h3><p>Records matched to the same plant and case date. Correlation does not prove causation.</p></div></div>
              <DataTable
                headers={['TYPE', 'RECORD', 'DATE / TIME', 'DESCRIPTION', 'STATUS / SEVERITY']}
                rows={evidenceRows}
                emptyMessage="No alarm or maintenance records matched this case date. Check inverter telemetry and weather conditions."
              />
              <div className="panel-heading" style={{ marginTop: 22 }}><div><h3>Inverter performance in this plant</h3><p>Use this list to prioritize equipment-level inspection.</p></div></div>
              <DataTable
                headers={['INVERTER', 'ACTUAL ENERGY', 'EXPECTED ENERGY', 'PERFORMANCE', 'MISSING INTERVALS', 'HEALTH']}
                rows={selectedInvestigationEvidence.inverters.map(row => [
                  row.inverter_id,
                  formatEnergy(row.actual),
                  formatEnergy(row.expected),
                  row.performance === null ? '—' : `${row.performance.toFixed(1)}%`,
                  row.missingIntervals,
                  <span className={`case-status ${row.status === 'Healthy' ? 'resolved' : 'review'}`}>{row.status}</span>
                ])}
                emptyMessage="No inverter-level records found for this plant."
              />
              <p style={{ fontSize: 12, color: 'var(--color-text-secondary)', marginTop: 14 }}>Root cause is not automatically confirmed. Validate alarm timing, maintenance notes, irradiance, and inverter telemetry before closing this case.</p>
            </article>
          )}

          <article className="panel">
            <div className="panel-heading"><div><h2>Missing interval review</h2><p>Expected plant timestamps compared with readings received per inverter.</p></div></div>
            <DataTable
              headers={['INVERTER', 'PLANT', 'EXPECTED INTERVALS', 'MISSING INTERVALS', 'EXAMPLE DATES']}
              rows={missingIntervals.map(row => [row.inverter_id, row.plant_id, row.expected_intervals, row.missing_intervals, row.examples])}
              emptyMessage="No missing intervals detected by this comparison."
            />
          </article>
        </>
      )
    }

    if (active === 'Predictive Intelligence') {
      return (
        <>
          <div className="stats-grid">
            <MetricCard label="7-day generation forecast" value={formatEnergy(predictiveInsights.forecastTotal)} change="Trend-based estimate" icon={ChartNoAxesCombined} positive />
            <MetricCard label="Anomaly flags" value={predictiveInsights.anomalyCount} change="Low output / unusual deviation" icon={AlertTriangle} positive={false} />
            <MetricCard label="High maintenance risk" value={predictiveInsights.highRisk} change="Heuristic equipment priority" icon={Wrench} positive={false} />
            <MetricCard label="Inverters assessed" value={predictiveInsights.maintenanceRisk.length} change="Selected plant scope" icon={Gauge} positive />
          </div>
          <article className="panel">
            <div className="panel-heading">
              <div><h2>7-day generation forecast</h2><p>Linear trend extrapolation from up to the last 14 available daily observations</p></div>
              <span className="case-status review">Estimate · Not live forecast</span>
            </div>
            <DataTable
              headers={['FORECAST DATE', 'ESTIMATED GENERATION', 'METHOD']}
              rows={predictiveInsights.forecast.map(row => [formatDate(row.date), formatEnergy(row.forecast_kwh), row.method])}
              emptyMessage="Insufficient historical data to generate a forecast."
            />
          </article>
          <article className="panel">
            <div className="panel-heading">
              <div><h2>Generation anomaly review</h2><p>Flags days below 80% of baseline or more than two standard deviations below historical performance ratio</p></div>
            </div>
            <DataTable
              headers={['DATE', 'ACTUAL ENERGY', 'EXPECTED ENERGY', 'PERFORMANCE', 'DEVIATION']}
              rows={predictiveInsights.anomalies.map(row => [formatDate(row.date), formatEnergy(row.actual), formatEnergy(row.baseline), `${row.performance_pct.toFixed(1)}%`, `${row.deviation_z.toFixed(2)}σ`])}
              emptyMessage="No generation anomalies detected using the selected thresholds."
            />
          </article>
          <article className="panel">
            <div className="panel-heading">
              <div><h2>Predictive maintenance priority</h2><p>Transparent heuristic score using performance, missing intervals and associated alarm counts. This is not a trained failure model.</p></div>
            </div>
            <DataTable
              headers={['PLANT', 'INVERTER', 'HEALTH', 'ALARMS', 'MISSING INTERVALS', 'RISK SCORE', 'PRIORITY']}
              rows={predictiveInsights.maintenanceRisk.map(row => [
                row.plant_id, row.inverter_id, row.status, row.relatedAlarms,
                row.missingIntervals, `${row.riskScore}/100`,
                <span className={`case-status ${row.risk === 'Low' ? 'resolved' : 'review'}`}>{row.risk}</span>
              ])}
              emptyMessage="No inverter health records available."
            />
          </article>
          <p className="predictive-disclaimer">Important: forecasts are simple historical trend estimates and may be inaccurate when weather, curtailment, outages or seasonality change. Risk scores prioritize inspections; they do not predict certain equipment failure. Validate findings with plant operators.</p>
        </>
      )
    }

    if (active === 'Reports') {
      const monthlyMap = new Map()
      chartRows.forEach(row => {
        const month = String(row.date || '').slice(0, 7)
        if (!month) return
        if (!monthlyMap.has(month)) monthlyMap.set(month, { month, actual: 0, expected: 0 })
        const item = monthlyMap.get(month)
        item.actual += Number(row.actual || 0)
        item.expected += Number(row.baseline || 0)
      })
      const monthlySummary = [...monthlyMap.values()].sort((a, b) => a.month.localeCompare(b.month))
      const reportPlantRows = plantMetrics.map(plant => ({
        plant_id: plant.plant_id,
        plant_name: plant.plant_name,
        capacity_kw: Number(plant.installed_capacity_kw || 0),
        actual_energy_kwh: Number(plant.actual || 0),
        expected_energy_kwh: Number(plant.baseline || 0),
        performance_pct: plant.performance === null ? '' : Number(plant.performance.toFixed(2)),
        estimated_shortfall_kwh: Number(Math.max(0, plant.baseline - plant.actual).toFixed(2))
      }))
      const reportMonthlyRows = monthlySummary.map(item => ({
        month: item.month,
        actual_energy_kwh: Number(item.actual.toFixed(2)),
        expected_energy_kwh: Number(item.expected.toFixed(2)),
        performance_pct: item.expected > 0 ? Number((item.actual / item.expected * 100).toFixed(2)) : '',
        estimated_shortfall_kwh: Number(Math.max(0, item.expected - item.actual).toFixed(2))
      }))
      const reportCaseRows = investigations.map(row => ({
        case_id: row.case_id,
        plant_id: row.plant_id,
        date: row.date,
        actual_kwh: Number(row.actual_kwh),
        expected_kwh: Number(row.expected_kwh),
        shortfall_pct: Number(row.shortfall_pct),
        related_alarms: row.related_alarms,
        related_tickets: row.related_tickets,
        status: row.status
      }))
      const exportExecutiveCSV = () => {
        const rows = [
          ...reportPlantRows.map(row => ({ section: 'Plant performance', ...row })),
          ...reportMonthlyRows.map(row => ({ section: 'Monthly trend', ...row })),
          ...reportCaseRows.map(row => ({ section: 'Investigation', ...row }))
        ]
        downloadCSV('solariq-executive-report.csv', rows)
      }
      const portfolioPerformance = metrics.expectedEnergy > 0
        ? metrics.actualEnergy / metrics.expectedEnergy * 100 : null
      const estimatedLoss = Math.max(0, metrics.expectedEnergy - metrics.actualEnergy)
      return (
        <div className="executive-report">
          <article className="panel report-cover">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">SOLARIQ · EXECUTIVE INTELLIGENCE</p>
                <h2>Solar portfolio performance report</h2>
                <p>{selectedPlantName} · {dateRanges.find(range => range.value === dateRange)?.label || 'Selected period'}</p>
                <p>Generated {new Date().toLocaleString('en-IN')}</p>
              </div>
              <div className="report-actions no-print">
                <button className="date-button" onClick={exportExecutiveCSV}><Download size={16} /> Export CSV</button>
                <button className="date-button primary-action" onClick={() => window.print()}><FileText size={16} /> Save as PDF</button>
              </div>
            </div>
            <div className="stats-grid">
              <MetricCard label="Actual generation" value={formatEnergy(metrics.actualEnergy)} change="Selected reporting period" icon={Zap} positive />
              <MetricCard label="Expected generation" value={formatEnergy(metrics.expectedEnergy)} change="Baseline energy" icon={Activity} positive />
              <MetricCard label="Portfolio performance" value={portfolioPerformance === null ? '—' : `${portfolioPerformance.toFixed(1)}%`} change="Actual / expected" icon={Gauge} positive={portfolioPerformance !== null && portfolioPerformance >= 95} />
              <MetricCard label="Estimated energy shortfall" value={formatEnergy(estimatedLoss)} change="Positive baseline variance" icon={ArrowDownRight} positive={false} />
            </div>
            <p className="report-disclaimer">Reporting note: figures are calculated from the selected historical CSV dataset. Estimated shortfall is a baseline comparison, not a verified financial loss. Correlated alarms and maintenance records do not independently establish root cause.</p>
          </article>

          <article className="panel">
            <div className="panel-heading"><div><h2>Plant performance comparison</h2><p>Actual generation versus expected baseline by plant</p></div></div>
            <DataTable
              headers={['PLANT', 'CAPACITY', 'ACTUAL ENERGY', 'EXPECTED ENERGY', 'PERFORMANCE', 'EST. SHORTFALL']}
              rows={reportPlantRows.map(row => [
                `${row.plant_name} (${row.plant_id})`,
                `${formatNumber(row.capacity_kw)} kW`,
                formatEnergy(row.actual_energy_kwh),
                formatEnergy(row.expected_energy_kwh),
                row.performance_pct === '' ? '—' : `${row.performance_pct.toFixed(1)}%`,
                formatEnergy(row.estimated_shortfall_kwh)
              ])}
              emptyMessage="No plant performance data available."
            />
          </article>

          <article className="panel">
            <div className="panel-heading"><div><h2>Monthly generation trend</h2><p>Monthly actual and expected energy totals</p></div></div>
            <DataTable
              headers={['MONTH', 'ACTUAL ENERGY', 'EXPECTED ENERGY', 'PERFORMANCE', 'EST. SHORTFALL']}
              rows={reportMonthlyRows.map(row => [
                row.month,
                formatEnergy(row.actual_energy_kwh),
                formatEnergy(row.expected_energy_kwh),
                row.performance_pct === '' ? '—' : `${row.performance_pct.toFixed(1)}%`,
                formatEnergy(row.estimated_shortfall_kwh)
              ])}
              emptyMessage="No monthly trend data available."
            />
          </article>

          <article className="panel">
            <div className="panel-heading"><div><h2>Operational investigation summary</h2><p>Performance review flags and related operational records</p></div></div>
            <div className="stats-grid">
              <MetricCard label="Review cases" value={investigations.length} change="Below 90% daily baseline" icon={Search} positive={false} />
              <MetricCard label="Related alarms" value={investigations.reduce((sum, row) => sum + Number(row.related_alarms || 0), 0)} change="Associated records" icon={AlertTriangle} positive={false} />
              <MetricCard label="Maintenance links" value={investigations.reduce((sum, row) => sum + Number(row.related_tickets || 0), 0)} change="Associated tickets" icon={Wrench} positive />
              <MetricCard label="Inverter records" value={inverterHealthRows.length} change="In selected plant scope" icon={Gauge} positive />
            </div>
            <DataTable
              headers={['CASE', 'PLANT', 'DATE', 'SHORTFALL', 'ALARMS', 'TICKETS', 'STATUS']}
              rows={investigations.slice(0, 20).map(row => [
                row.case_id, row.plant_id, formatDate(row.date),
                `${row.shortfall_pct}%`, row.related_alarms, row.related_tickets, row.status
              ])}
              emptyMessage="No investigation flags in the selected period."
            />
          </article>
        </div>
      )
    }

    if (active === 'Settings') {
      return (
        <article className="panel">
          <div className="panel-heading"><div><h2>SolarIQ settings</h2><p>Application and dataset information</p></div></div>
          <div className="plant-row">
            <Database size={20} />
            <div className="plant-info">
              <b>Dataset connection</b>
              <small>frontend/public/data</small>
            </div>
            <span className="plant-status healthy">Connected</span>
          </div>
          <div className="plant-row">
            <Activity size={20} />
            <div className="plant-info">
              <b>Data records loaded</b>
              <small>{Object.values(solarData.summary).reduce((a, b) => a + b, 0).toLocaleString()} records across nine datasets</small>
            </div>
            <CheckCircle2 color="green" />
          </div>
          <div className="plant-row">
            <Clock size={20} />
            <div className="plant-info">
              <b>Last loaded</b>
              <small>{new Date(solarData.loadedAt).toLocaleString()}</small>
            </div>
          </div>
          <button className="date-button" onClick={() => setReload(value => value + 1)}>
            <RefreshCw size={16} /> Reload datasets
          </button>
          <button className="date-button" onClick={() => setDarkMode(value => !value)} style={{ marginLeft: 10 }}>
            {darkMode ? <Sun size={16} /> : <Moon size={16} />}
            Toggle appearance
          </button>
        </article>
      )
    }

    return null
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${menuOpen ? 'sidebar-open' : ''}`}>
        <div className="brand">
          <div className="brand-mark"><Sun size={23} /></div>
          <div><strong>SolarIQ</strong><span>PLANT INTELLIGENCE</span></div>
        </div>

        <div className="workspace-label">WORKSPACE</div>

        <nav>
          {navItems.map(([label, Icon]) => (
            <button
              key={label}
              className={`nav-item ${active === label ? 'active' : ''}`}
              onClick={() => changePage(label)}
            >
              <Icon size={18} />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="status-dot" />
          CSV connected
          <small>SolarIQ v1.0.0 · Local dataset</small>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <button
            className="icon-button mobile-menu"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label="Toggle menu"
          >
            <Menu />
          </button>

          <div className="breadcrumb">
            Workspace <span>/</span> <b>{active}</b>
          </div>

          <div className="top-actions">
            <span className="live-pill">
              <i /> CSV DATA
            </span>

            <span className="live-pill">
              <i /> API {apiStatus.toUpperCase()}
            </span>
            <button
              className="icon-button"
              onClick={() => setDarkMode(value => !value)}
              aria-label="Toggle theme"
            >
              {darkMode ? <Sun size={19} /> : <Moon size={19} />}
            </button>
            <button
              className="icon-button"
              onClick={() => changePage('Equipment Alarms')}
              aria-label="View alarms"
            >
              <Bell size={19} />
            </button>
            <div className="avatar">SA</div>
          </div>
        </header>

        <section className="content">
          <div className="page-heading">
            <div>
              <p className="eyebrow">SOLAR OPERATIONS CENTER</p>
              <h1>{active}</h1>
              <p className="subheading">
                {selectedPlantName} · Data-driven solar performance investigation
              </p>
            </div>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <select
                className="date-button"
                value={selectedPlant}
                onChange={event => setSelectedPlant(event.target.value)}
                aria-label="Select solar plant"
              >
                <option value="ALL">All plants</option>
                {solarData.plants.map(plant => (
                  <option key={plant.plant_id} value={plant.plant_id}>
                    {plant.plant_name}
                  </option>
                ))}
              </select>

              <select
                className="date-button"
                value={dateRange}
                onChange={event => setDateRange(event.target.value)}
                aria-label="Select date range"
              >
                {dateRanges.map(range => (
                  <option key={range.value} value={range.value}>
                    {range.label}
                  </option>
                ))}
              </select>

              <button
                className="icon-button"
                onClick={() => setReload(value => value + 1)}
                aria-label="Reload datasets"
                title="Reload datasets"
              >
                <RefreshCw size={17} />
              </button>
            </div>
          </div>

          <div className="notice">
            <strong>Connected dataset:</strong> Figures are calculated from your local CSV files. Historical sample data is not live plant telemetry.
          </div>

          {renderPage()}

          <footer>
            SolarIQ · Solar Plant Intelligence & Investigation Platform
            <span>Evidence-based analysis · No unverified root-cause claims</span>
          </footer>
        </section>
      </main>
    </div>
  )
}
