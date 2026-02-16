'use client'

import { useState, useCallback } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { copyToClipboard } from '@/lib/clipboard'
import { cn } from '@/lib/utils'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import {
  RiShieldKeyholeLine,
  RiMoneyDollarCircleLine,
  RiGovernmentLine,
  RiFileCopyLine,
  RiRefreshLine,
  RiFlashlightLine,
  RiAlertLine,
  RiCheckLine,
  RiLoader4Line,
  RiBarChartBoxLine,
  RiInformationLine,
} from 'react-icons/ri'

// --- Constants ---

const AGENT_ID = '699327d425423df058acddb0'

interface Section {
  title: string
  focus_area: string
  talking_points: string[]
  key_stat: string
}

interface AgentResult {
  sections: Section[]
  executive_summary: string
  generated_for: string
}

interface FocusChip {
  id: string
  label: string
  icon: React.ReactNode
}

const FOCUS_CHIPS: FocusChip[] = [
  { id: 'traditional', label: 'vs Traditional Encryption', icon: <RiShieldKeyholeLine className="w-4 h-4" /> },
  { id: 'implementation', label: 'Implementation & Costs', icon: <RiMoneyDollarCircleLine className="w-4 h-4" /> },
  { id: 'regulatory', label: 'Regulatory & Compliance', icon: <RiGovernmentLine className="w-4 h-4" /> },
]

const SAMPLE_DATA: AgentResult = {
  sections: [
    {
      title: 'Quantum vs. Traditional Encryption',
      focus_area: 'vs Traditional Encryption',
      talking_points: [
        'Traditional RSA-2048 and ECC encryption will be breakable by fault-tolerant quantum computers running Shor\'s algorithm, estimated within the next 10-15 years.',
        'Quantum Key Distribution (QKD) uses the laws of physics rather than mathematical complexity, making it theoretically unbreakable regardless of computational advances.',
        'Post-quantum cryptography (PQC) algorithms like CRYSTALS-Kyber and CRYSTALS-Dilithium have been standardized by NIST and can run on existing infrastructure.',
        'The "harvest now, decrypt later" threat means adversaries are already collecting encrypted data to decrypt once quantum computers mature.',
        'Hybrid encryption approaches combining classical and post-quantum algorithms provide a pragmatic migration path without sacrificing current security guarantees.',
      ],
      key_stat: 'NIST estimates a cryptographically relevant quantum computer could emerge by 2035, affecting 20+ billion connected devices.',
    },
    {
      title: 'Implementation Roadmap & Cost Considerations',
      focus_area: 'Implementation & Costs',
      talking_points: [
        'A phased crypto-agility approach allows organizations to inventory current cryptographic assets, prioritize high-value data, and migrate incrementally.',
        'QKD hardware deployments currently cost $100K-$500K per node, making them viable primarily for government, defense, and financial sector backbone networks.',
        'Software-based PQC migration is significantly more affordable -- most organizations can begin with library upgrades and TLS configuration changes.',
        'Key management infrastructure must be upgraded to handle larger key sizes; PQC keys can be 10-100x larger than current RSA keys.',
      ],
      key_stat: 'The global quantum-safe security market is projected to reach $9.5 billion by 2029, growing at 38% CAGR.',
    },
    {
      title: 'Regulatory & Compliance Landscape',
      focus_area: 'Regulatory & Compliance',
      talking_points: [
        'The White House issued NSM-10 in 2022, directing federal agencies to begin quantum-resistant migration by 2025 with full transition by 2035.',
        'The EU\'s Cyber Resilience Act and ENISA guidelines now include quantum-readiness requirements for critical infrastructure operators.',
        'Financial regulators (SEC, EBA) are signaling that quantum risk must be included in enterprise risk management frameworks starting 2025.',
        'Companies handling classified or sensitive government data face contractual obligations to adopt CNSA 2.0 quantum-resistant algorithms.',
        'Early adoption of quantum-safe encryption can serve as a competitive differentiator in regulated industries like healthcare, finance, and defense.',
      ],
      key_stat: 'Over 60% of Fortune 500 companies have not yet begun quantum-readiness assessments, per a 2024 Deloitte survey.',
    },
  ],
  executive_summary:
    'Quantum computing poses a material risk to current encryption standards within the next decade. Organizations should begin a phased migration to post-quantum cryptography now, prioritizing high-value data assets and regulatory compliance. The cost of inaction -- both in data exposure and regulatory penalties -- far exceeds the investment in quantum-readiness. A crypto-agility strategy, starting with cryptographic inventory and hybrid deployments, provides the most pragmatic path forward.',
  generated_for: 'General executive audience -- fintech and regulated industries',
}

// --- Helpers ---

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return <h4 key={i} className="font-semibold text-sm mt-3 mb-1">{line.slice(4)}</h4>
        if (line.startsWith('## '))
          return <h3 key={i} className="font-semibold text-base mt-3 mb-1">{line.slice(3)}</h3>
        if (line.startsWith('# '))
          return <h2 key={i} className="font-bold text-lg mt-4 mb-2">{line.slice(2)}</h2>
        if (line.startsWith('- ') || line.startsWith('* '))
          return <li key={i} className="ml-4 list-disc text-sm">{formatInline(line.slice(2))}</li>
        if (/^\d+\.\s/.test(line))
          return <li key={i} className="ml-4 list-decimal text-sm">{formatInline(line.replace(/^\d+\.\s/, ''))}</li>
        if (!line.trim()) return <div key={i} className="h-1" />
        return <p key={i} className="text-sm">{formatInline(line)}</p>
      })}
    </div>
  )
}

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? <strong key={i} className="font-semibold">{part}</strong> : part
  )
}

function parseAgentResult(raw: unknown): AgentResult | null {
  let parsed = raw as Record<string, unknown>
  if (typeof parsed === 'string') {
    try { parsed = JSON.parse(parsed) } catch { return null }
  }
  if (parsed?.text && typeof parsed.text === 'string') {
    try { parsed = JSON.parse(parsed.text) } catch { return null }
  }
  if (!parsed || typeof parsed !== 'object') return null
  return {
    sections: Array.isArray((parsed as Record<string, unknown>).sections) ? (parsed as Record<string, unknown>).sections as Section[] : [],
    executive_summary: typeof (parsed as Record<string, unknown>).executive_summary === 'string' ? (parsed as Record<string, unknown>).executive_summary as string : '',
    generated_for: typeof (parsed as Record<string, unknown>).generated_for === 'string' ? (parsed as Record<string, unknown>).generated_for as string : '',
  }
}

function buildAgentMessage(selectedFocuses: string[], context: string): string {
  const focusLabels = selectedFocuses
    .map((id) => FOCUS_CHIPS.find((c) => c.id === id)?.label)
    .filter(Boolean)
    .join(', ')
  const contextPart = context.trim() ? context.trim() : 'general audience'
  return `Generate executive-ready talking points on quantum encryption focusing on: ${focusLabels}. Additional context: ${contextPart}`
}

function formatAllSectionsAsText(data: AgentResult): string {
  const lines: string[] = []
  if (data.executive_summary) {
    lines.push('EXECUTIVE SUMMARY')
    lines.push(data.executive_summary)
    lines.push('')
  }
  const sections = Array.isArray(data.sections) ? data.sections : []
  for (const section of sections) {
    lines.push((section?.title ?? 'Section').toUpperCase())
    const points = Array.isArray(section?.talking_points) ? section.talking_points : []
    for (const point of points) {
      lines.push(`  - ${point}`)
    }
    if (section?.key_stat) {
      lines.push(`  Key Stat: ${section.key_stat}`)
    }
    lines.push('')
  }
  if (data.generated_for) {
    lines.push(`Generated for: ${data.generated_for}`)
  }
  return lines.join('\n')
}

// --- Sub-components ---

function StickyHeader() {
  return (
    <header className="sticky top-0 z-50 border-b border-border bg-background/90 backdrop-blur-sm">
      <div className="mx-auto max-w-3xl px-4 py-4 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground" style={{ fontFamily: 'Cormorant Garamond, Georgia, serif' }}>Quantum Encryption Briefing</h1>
          <p className="text-xs text-muted-foreground mt-0.5">Executive-ready talking points in seconds</p>
        </div>
        <RiShieldKeyholeLine className="w-6 h-6 text-accent-foreground opacity-60" style={{ color: 'hsl(36 60% 31%)' }} />
      </div>
    </header>
  )
}

function FocusChips({
  selected,
  onToggle,
}: {
  selected: string[]
  onToggle: (id: string) => void
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {FOCUS_CHIPS.map((chip) => {
        const isSelected = selected.includes(chip.id)
        return (
          <button
            key={chip.id}
            type="button"
            onClick={() => onToggle(chip.id)}
            className={cn(
              'inline-flex items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium transition-all duration-200 cursor-pointer',
              isSelected
                ? 'border-accent bg-accent text-accent-foreground shadow-sm'
                : 'border-border bg-secondary text-secondary-foreground hover:border-muted-foreground'
            )}
            style={isSelected ? { borderColor: 'hsl(36 60% 31%)', backgroundColor: 'hsl(36 60% 31%)' } : undefined}
          >
            {chip.icon}
            {chip.label}
          </button>
        )
      })}
    </div>
  )
}

function SkeletonOutput() {
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <Skeleton className="h-5 w-48" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-4 w-full mb-2" />
          <Skeleton className="h-4 w-5/6 mb-2" />
          <Skeleton className="h-4 w-4/6" />
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="pb-3">
          <Skeleton className="h-5 w-56" />
        </CardHeader>
        <CardContent className="space-y-2">
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-5/6" />
          <Skeleton className="h-3 w-4/6" />
          <div className="mt-3">
            <Skeleton className="h-8 w-72 rounded-md" />
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="pb-3">
          <Skeleton className="h-5 w-44" />
        </CardHeader>
        <CardContent className="space-y-2">
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-5/6" />
          <Skeleton className="h-3 w-3/6" />
          <div className="mt-3">
            <Skeleton className="h-8 w-64 rounded-md" />
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

function SectionCard({ section }: { section: Section }) {
  const title = section?.title ?? 'Untitled Section'
  const focusArea = section?.focus_area ?? ''
  const talkingPoints = Array.isArray(section?.talking_points) ? section.talking_points : []
  const keyStat = section?.key_stat ?? ''

  return (
    <Card className="border-border">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <CardTitle className="text-base font-semibold" style={{ fontFamily: 'Cormorant Garamond, Georgia, serif' }}>{title}</CardTitle>
          {focusArea && (
            <Badge variant="outline" className="text-xs whitespace-nowrap shrink-0">{focusArea}</Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="pt-0 space-y-3">
        <ul className="space-y-2.5">
          {talkingPoints.map((point, idx) => (
            <li key={idx} className="flex gap-2.5 text-sm leading-relaxed text-card-foreground">
              <span className="mt-1.5 block h-1.5 w-1.5 rounded-full shrink-0" style={{ backgroundColor: 'hsl(36 60% 31%)' }} />
              <span>{typeof point === 'string' ? point : String(point)}</span>
            </li>
          ))}
        </ul>
        {keyStat && (
          <div className="mt-4 flex items-start gap-2.5 rounded-md border border-border bg-secondary/50 px-3 py-2.5">
            <RiBarChartBoxLine className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'hsl(36 60% 31%)' }} />
            <p className="text-xs leading-relaxed text-muted-foreground"><span className="font-semibold text-secondary-foreground">Key Stat:</span> {keyStat}</p>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function OutputDisplay({
  data,
  onRegenerate,
}: {
  data: AgentResult
  onRegenerate: () => void
}) {
  const [copied, setCopied] = useState(false)
  const sections = Array.isArray(data?.sections) ? data.sections : []
  const summary = data?.executive_summary ?? ''
  const generatedFor = data?.generated_for ?? ''

  const handleCopy = useCallback(async () => {
    const text = formatAllSectionsAsText(data)
    const success = await copyToClipboard(text)
    if (success) {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }, [data])

  return (
    <div className="space-y-4">
      {/* Header bar with copy button */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          {generatedFor && (
            <span className="text-xs text-muted-foreground">Generated for: <span className="text-secondary-foreground">{generatedFor}</span></span>
          )}
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={handleCopy}
          className="gap-1.5 text-xs text-muted-foreground hover:text-foreground"
        >
          {copied ? (
            <>
              <RiCheckLine className="w-3.5 h-3.5" />
              Copied
            </>
          ) : (
            <>
              <RiFileCopyLine className="w-3.5 h-3.5" />
              Copy All
            </>
          )}
        </Button>
      </div>

      {/* Executive Summary */}
      {summary && (
        <Card className="border-border">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Executive Summary</CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            {renderMarkdown(summary)}
          </CardContent>
        </Card>
      )}

      {/* Section cards */}
      {sections.map((section, idx) => (
        <SectionCard key={idx} section={section} />
      ))}

      {/* Regenerate link */}
      <div className="flex justify-center pt-2">
        <button
          type="button"
          onClick={onRegenerate}
          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors duration-200 cursor-pointer"
        >
          <RiRefreshLine className="w-3.5 h-3.5" />
          Regenerate or refine with more context
        </button>
      </div>
    </div>
  )
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="w-12 h-12 rounded-full bg-secondary flex items-center justify-center mb-4">
        <RiShieldKeyholeLine className="w-6 h-6 text-muted-foreground" />
      </div>
      <p className="text-sm text-muted-foreground max-w-xs">Select your focus areas above to get started.</p>
    </div>
  )
}

function ErrorDisplay({
  message,
  onRetry,
}: {
  message: string
  onRetry: () => void
}) {
  return (
    <Card className="border-destructive/50">
      <CardContent className="flex items-start gap-3 pt-6">
        <RiAlertLine className="w-5 h-5 shrink-0 text-destructive" />
        <div className="flex-1 space-y-2">
          <p className="text-sm text-foreground">Something went wrong while generating your briefing.</p>
          <p className="text-xs text-muted-foreground">{message}</p>
          <Button variant="outline" size="sm" onClick={onRetry} className="mt-2 gap-1.5">
            <RiRefreshLine className="w-3.5 h-3.5" />
            Try Again
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

function AgentInfoBar({ isActive }: { isActive: boolean }) {
  return (
    <div className="border-t border-border pt-4 mt-8">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <RiInformationLine className="w-3.5 h-3.5 shrink-0" />
        <span>Powered by</span>
        <span className="font-medium text-secondary-foreground">Quantum Encryption Talking Points Agent</span>
        <span className="text-muted-foreground/60">|</span>
        <span className="flex items-center gap-1">
          <span className={cn('inline-block h-1.5 w-1.5 rounded-full', isActive ? 'bg-green-500 animate-pulse' : 'bg-muted-foreground/40')} />
          {isActive ? 'Processing' : 'Ready'}
        </span>
      </div>
    </div>
  )
}

// --- Main Page ---

export default function Page() {
  const [selectedFocuses, setSelectedFocuses] = useState<string[]>([])
  const [contextInput, setContextInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [resultData, setResultData] = useState<AgentResult | null>(null)
  const [showSampleData, setShowSampleData] = useState(false)

  const handleToggleFocus = useCallback((id: string) => {
    setSelectedFocuses((prev) =>
      prev.includes(id) ? prev.filter((f) => f !== id) : [...prev, id]
    )
  }, [])

  const handleGenerate = useCallback(async () => {
    if (selectedFocuses.length === 0) return
    setLoading(true)
    setError(null)
    setResultData(null)

    try {
      const message = buildAgentMessage(selectedFocuses, contextInput)
      const result = await callAIAgent(message, AGENT_ID)

      if (result.success) {
        const parsed = parseAgentResult(result?.response?.result)
        if (parsed && (Array.isArray(parsed.sections) && parsed.sections.length > 0)) {
          setResultData(parsed)
        } else {
          setError('The agent returned an unexpected response format. Please try again.')
        }
      } else {
        setError(result?.error ?? result?.response?.message ?? 'An unknown error occurred.')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'A network error occurred.')
    } finally {
      setLoading(false)
    }
  }, [selectedFocuses, contextInput])

  const handleRegenerate = useCallback(() => {
    handleGenerate()
  }, [handleGenerate])

  const displayData = showSampleData ? SAMPLE_DATA : resultData
  const isDisabled = selectedFocuses.length === 0

  return (
    <div className="min-h-screen bg-background text-foreground">
      <StickyHeader />

      <main className="mx-auto max-w-3xl px-4 py-8 space-y-6">
        {/* Sample Data Toggle */}
        <div className="flex items-center justify-end gap-2">
          <label htmlFor="sample-toggle" className="text-xs text-muted-foreground cursor-pointer select-none">
            Sample Data
          </label>
          <Switch
            id="sample-toggle"
            checked={showSampleData}
            onCheckedChange={setShowSampleData}
          />
        </div>

        {/* Input Section */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold" style={{ fontFamily: 'Cormorant Garamond, Georgia, serif' }}>Select Focus Areas</CardTitle>
            <p className="text-xs text-muted-foreground mt-1">Choose one or more topics for your briefing</p>
          </CardHeader>
          <CardContent className="space-y-4">
            <FocusChips selected={selectedFocuses} onToggle={handleToggleFocus} />

            <Separator />

            <div className="space-y-2">
              <label htmlFor="context-input" className="text-xs font-medium text-muted-foreground">Additional Context (optional)</label>
              <Textarea
                id="context-input"
                placeholder="Add specifics -- industry, company stage, audience..."
                value={contextInput}
                onChange={(e) => setContextInput(e.target.value)}
                rows={2}
                className="resize-none bg-input border-border text-foreground placeholder:text-muted-foreground/60 focus:ring-ring"
              />
            </div>

            <Button
              onClick={handleGenerate}
              disabled={isDisabled || loading}
              className="w-full gap-2 font-medium"
              style={!isDisabled && !loading ? { backgroundColor: 'hsl(36 60% 31%)', color: 'hsl(35 20% 95%)' } : undefined}
            >
              {loading ? (
                <>
                  <RiLoader4Line className="w-4 h-4 animate-spin" />
                  Generating...
                </>
              ) : (
                <>
                  <RiFlashlightLine className="w-4 h-4" />
                  Generate Talking Points
                </>
              )}
            </Button>
          </CardContent>
        </Card>

        {/* Output Section */}
        {loading && <SkeletonOutput />}

        {!loading && error && (
          <ErrorDisplay message={error} onRetry={handleRegenerate} />
        )}

        {!loading && !error && displayData && (
          <OutputDisplay data={displayData} onRegenerate={handleRegenerate} />
        )}

        {!loading && !error && !displayData && (
          <EmptyState />
        )}

        {/* Agent Info */}
        <AgentInfoBar isActive={loading} />
      </main>
    </div>
  )
}
