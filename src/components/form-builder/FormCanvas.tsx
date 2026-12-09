import { alfa } from '@/lib/alfa'
import { useMemo, useCallback, useEffect, useRef, memo } from 'react'
import {
  ReactFlow, Background, BackgroundVariant,
  Controls, MiniMap,
  useNodesState, useEdgesState,
  Handle, Position,
  MarkerType,
  Panel,
  type Node, type Edge, type NodeProps,
  type Connection, type EdgeChange,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { CheckCircle, XCircle, GitBranch } from 'lucide-react'
import type { FormNode, LogicJump } from './FormBuilder'
import { TYPE_META, SCREEN_TYPES, uid } from './formConstants'

// ── Constants ─────────────────────────────────────────────────

const NODE_W   = 260
const NODE_GAP = 210

// Heights used to compute per-option handle Y positions
const HEADER_H   = 34
const BODY_PAD_T = 8
const TITLE_H    = 38  // 2-line clamp at 13px * 1.35 ≈ 35px + margin
const OPTS_TOP   = HEADER_H + BODY_PAD_T + TITLE_H + 6  // gap after title
const OPT_ROW_H  = 22  // each option pill row

function optHandleTop(i: number) {
  return OPTS_TOP + i * OPT_ROW_H + OPT_ROW_H / 2
}

// ── Auto-layout ───────────────────────────────────────────────

function defaultPos(index: number) {
  return { x: 300, y: 60 + index * NODE_GAP }
}

// ── Build RF nodes ─────────────────────────────────────────────

type FlowNodeData = {
  node:     FormNode
  index:    number
}

function buildRFNodes(
  nodes: FormNode[],
  selectedId: string | null,
  saved: Record<string, { x: number; y: number }>,
): Node[] {
  const rfNodes: Node[] = nodes.map((node, idx) => ({
    id:       node.id,
    type:     'formNode',
    position: saved[node.id] ?? defaultPos(idx),
    data:     { node, index: idx } satisfies FlowNodeData,
    selected: node.id === selectedId,
  }))

  const midY = (nodes.length / 2) * NODE_GAP + 60

  const needsEnd  = nodes.some(n => n.logicJumps.some(j => j.jumpToNodeId === '__end__'))
  const needsDisq = nodes.some(n => n.logicJumps.some(j => j.jumpToNodeId === '__disqualify__'))

  if (needsEnd) {
    rfNodes.push({
      id: '__end__',
      type: 'terminalNode',
      position: saved['__end__'] ?? { x: 650, y: midY },
      data: { type: 'end' },
    })
  }

  if (needsDisq) {
    rfNodes.push({
      id: '__disqualify__',
      type: 'terminalNode',
      position: saved['__disqualify__'] ?? { x: 650, y: midY + 140 },
      data: { type: 'disqualify' },
    })
  }

  return rfNodes
}

// ── Build RF edges ─────────────────────────────────────────────

function buildRFEdges(nodes: FormNode[]): Edge[] {
  const edges: Edge[] = []
  const nodeIds = new Set(nodes.map(n => n.id))

  nodes.forEach((node, idx) => {
    const jumpDests = new Set(
      node.logicJumps.map(j => j.jumpToNodeId).filter(Boolean),
    )
    const hasOptions = (node.type === 'radio' || node.type === 'select') && node.options.length > 0

    // Sequential edge (dashed = default flow)
    if (idx < nodes.length - 1) {
      const nextId = nodes[idx + 1].id
      edges.push({
        id:           `seq-${node.id}`,
        source:       node.id,
        sourceHandle: 'seq',
        target:       nextId,
        type:         'smoothstep',
        style:        { stroke: 'rgba(var(--tint), 0.18)', strokeWidth: 1.5 },
        markerEnd:    { type: MarkerType.ArrowClosed, color: 'var(--texto-mute)', width: 14, height: 14 },
        label:        jumpDests.size > 0 ? 'padrão' : undefined,
        labelStyle:   { fill: 'rgba(var(--tint), 0.28)', fontSize: 13 },
        labelBgStyle: { fill: 'var(--campo)', fillOpacity: 0.9 },
        labelBgPadding:      [4, 6] as [number, number],
        labelBgBorderRadius: 4,
        // Sequential edges are not selectable/deletable
        selectable:   false,
        deletable:    false,
      })
    }

    // Logic-jump edges (solid, colored)
    node.logicJumps.forEach(jump => {
      if (!jump.jumpToNodeId) return
      const isEnd  = jump.jumpToNodeId === '__end__'
      const isDisq = jump.jumpToNodeId === '__disqualify__'
      const exists = isEnd || isDisq || nodeIds.has(jump.jumpToNodeId)
      if (!exists) return

      const color       = isDisq ? 'var(--erro)' : 'var(--laranja-texto)'
      const srcHandle   = (hasOptions && jump.ifOption)
        ? `opt::${jump.ifOption}`
        : 'jump'

      edges.push({
        id:           `jump-${node.id}-${jump.id}`,
        source:       node.id,
        sourceHandle: srcHandle,
        target:       jump.jumpToNodeId,
        type:         'smoothstep',
        style:        { stroke: color, strokeWidth: 1.5 },
        markerEnd:    { type: MarkerType.ArrowClosed, color, width: 14, height: 14 },
        label:        jump.ifOption || (isEnd ? 'Encerrar' : isDisq ? 'Desqualificar' : undefined),
        labelStyle:   { fill: 'var(--texto)', fontSize: 13, fontWeight: 500 },
        labelBgStyle: { fill: 'var(--superficie)', fillOpacity: 0.95 },
        labelBgPadding:      [4, 8] as [number, number],
        labelBgBorderRadius: 4,
        // Store ids in data so we can parse on delete
        data:         { nodeId: node.id, jumpId: jump.id },
        selected:     false,
        deletable:    true,
      })
    })
  })

  return edges
}

// ── Handle styles ─────────────────────────────────────────────

const targetHandleStyle: React.CSSProperties = {
  background: 'rgba(var(--tint), 0.2)',
  border:     '2px solid var(--linha)',
  width:      10,
  height:     10,
}

const seqHandleStyle: React.CSSProperties = {
  background: 'rgba(var(--tint), 0.2)',
  border:     '2px solid var(--linha)',
  width:      10,
  height:     10,
}

const jumpHandleStyle: React.CSSProperties = {
  background: 'var(--laranja-acao)',
  border:     '2px solid var(--linha)',
  width:      9,
  height:     9,
}

function optHandleStyle(i: number): React.CSSProperties {
  return {
    background: 'var(--laranja-acao)',
    border:     '2px solid var(--linha)',
    width:      8,
    height:     8,
    top:        optHandleTop(i),
    right:      -4,
    transform:  'translateY(0)',
  }
}

// ── Custom node: FormFlowNode ─────────────────────────────────

const FormFlowNode = memo(function FormFlowNode({ data, selected }: NodeProps) {
  const { node, index } = data as FlowNodeData
  const meta      = TYPE_META[node.type]
  const Icon      = meta.icon
  const isScreen  = SCREEN_TYPES.includes(node.type)
  const hasJumps  = node.logicJumps.length > 0
  const hasOptions = (node.type === 'radio' || node.type === 'select') && node.options.length > 0
  const visibleOpts = node.options.slice(0, 5)

  return (
    <div style={{
      width:        NODE_W,
      background:   'var(--superficie)',
      border:       `1px solid ${selected ? 'var(--laranja-acao)' : 'rgba(var(--tint), 0.09)'}`,
      borderRadius: 12,
      boxShadow:    selected
        ? '0 0 0 3px color-mix(in srgb, var(--laranja-acao) 18%, transparent), 0 8px 24px rgba(0,0,0,0.5)'
        : '0 4px 16px rgba(0,0,0,0.4)',
      overflow:     'hidden',
      transition:   'border-color 0.15s, box-shadow 0.15s',
      cursor:       'pointer',
    }}>

      {/* Incoming handle (top) */}
      <Handle type="target" id="target" position={Position.Top} style={targetHandleStyle} />

      {/* Header */}
      <div style={{
        display:      'flex',
        alignItems:   'center',
        gap:          6,
        padding:      '8px 10px',
        borderBottom: '1px solid rgba(var(--tint), 0.06)',
        background:   `${alfa(meta.color, 5)}`,
        height:       HEADER_H,
        boxSizing:    'border-box',
      }}>
        <span style={{ fontSize: 13, color: 'var(--texto-mute)', fontWeight: 700, minWidth: 22 }}>
          {String(index + 1).padStart(2, '0')}
        </span>
        <div style={{
          display:    'flex',
          alignItems: 'center',
          gap:        4,
          padding:    '2px 7px',
          borderRadius: 999,
          background: `${alfa(meta.color, 9)}`,
          border:     `1px solid ${alfa(meta.color, 19)}`,
        }}>
          <Icon size={9} style={{ color: meta.color }} />
          <span style={{ fontSize: 13, fontWeight: 700, color: meta.color, letterSpacing: '0.04em' }}>
            {meta.label}
          </span>
        </div>
        {hasJumps && (
          <GitBranch size={10} style={{ color: 'var(--laranja-texto)', marginLeft: 'auto' }} />
        )}
      </div>

      {/* Body */}
      <div style={{ padding: `${BODY_PAD_T}px 10px 10px`, paddingRight: hasOptions ? 24 : 10 }}>
        <p style={{
          fontSize:            13,
          color:               node.title ? 'var(--texto)' : 'var(--texto-mute)',
          fontWeight:          500,
          lineHeight:          1.35,
          display:             '-webkit-box',
          WebkitLineClamp:     2,
          WebkitBoxOrient:     'vertical',
          overflow:            'hidden',
          height:              TITLE_H,
        }}>
          {node.title || 'Sem título'}
        </p>

        {/* Options list (radio/select) */}
        {hasOptions && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, marginTop: 6 }}>
            {visibleOpts.map(opt => (
              <div key={opt} style={{
                height:      OPT_ROW_H,
                display:     'flex',
                alignItems:  'center',
              }}>
                <span style={{
                  fontSize:     13,
                  padding:      '2px 6px',
                  borderRadius: 4,
                  background:   'rgba(var(--tint), 0.05)',
                  color:        'var(--texto-sub)',
                  border:       '1px solid rgba(var(--tint), 0.07)',
                  maxWidth:     180,
                  overflow:     'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace:   'nowrap',
                }}>{opt}</span>
              </div>
            ))}
            {node.options.length > 5 && (
              <span style={{ fontSize: 13, color: 'var(--texto-mute)', height: OPT_ROW_H, lineHeight: `${OPT_ROW_H}px` }}>
                +{node.options.length - 5} mais
              </span>
            )}
          </div>
        )}

        {/* PDF indicator */}
        {node.pdfUrl && (
          <p style={{ fontSize: 13, color: 'var(--laranja-texto)', marginTop: 5 }}>PDF de termos anexado</p>
        )}

        {/* Screen badge */}
        {isScreen && (
          <p style={{ fontSize: 13, color: 'var(--texto-mute)', marginTop: 4 }}>
            Tela de {node.type === 'welcome' ? 'boas-vindas' : 'encerramento / pagamento'}
          </p>
        )}
      </div>

      {/* Per-option source handles (right side) */}
      {hasOptions && visibleOpts.map((opt, i) => (
        <Handle
          key={opt}
          type="source"
          position={Position.Right}
          id={`opt::${opt}`}
          style={optHandleStyle(i)}
          title={opt}
        />
      ))}

      {/* Jump handle for non-option nodes (right center) */}
      {!hasOptions && (
        <Handle
          type="source"
          position={Position.Right}
          id="jump"
          style={jumpHandleStyle}
        />
      )}

      {/* Sequential handle (bottom) — auto-flow, not user-draggable for creation */}
      <Handle
        type="source"
        position={Position.Bottom}
        id="seq"
        style={seqHandleStyle}
        isConnectable={false}
      />
    </div>
  )
})

// ── Custom node: terminal (end / disqualify) ──────────────────

const TerminalNode = memo(function TerminalNode({ data }: NodeProps) {
  const isEnd  = (data as { type: string }).type === 'end'
  const color  = isEnd ? 'var(--ok)' : 'var(--erro)'
  const Icon   = isEnd ? CheckCircle : XCircle
  const label  = isEnd ? 'Encerrar' : 'Desqualificar'

  return (
    <div style={{
      display:     'flex',
      alignItems:  'center',
      gap:         8,
      padding:     '8px 14px',
      background:  `${alfa(color, 5)}`,
      border:      `1px solid ${alfa(color, 19)}`,
      borderRadius: 999,
      boxShadow:   '0 4px 16px rgba(0,0,0,0.4)',
      cursor:      'default',
    }}>
      <Handle
        type="target"
        position={Position.Left}
        style={{ background: color, border: '2px solid var(--linha)', width: 10, height: 10 }}
      />
      <Icon size={13} style={{ color }} />
      <span style={{ fontSize: 13, fontWeight: 600, color }}>{label}</span>
    </div>
  )
})

const NODE_TYPES = { formNode: FormFlowNode, terminalNode: TerminalNode }

// ── FormCanvas ────────────────────────────────────────────────

export type CanvasPositions = Record<string, { x: number; y: number }>

interface FormCanvasProps {
  nodes:              FormNode[]
  selectedId:         string | null
  onSelect:           (id: string | null) => void
  positions:          CanvasPositions
  onPositionsChange:  (p: CanvasPositions) => void
  onChange:           (nodes: FormNode[]) => void
  // Toolbar callbacks
  onAddNode:          () => void
  onAddWelcome:       () => void
  onAddThankyou:      () => void
  onAddBankDeposit:   () => void
  onAddReceiptUpload: () => void
  onAddPaymentDone:   () => void
  onAddStripeCheckout:() => void
  onAddAssessment:    () => void
  hasWelcome:         boolean
}

export function FormCanvas({
  nodes, selectedId, onSelect, positions, onPositionsChange, onChange,
  onAddNode, onAddWelcome, onAddThankyou,
  onAddBankDeposit, onAddReceiptUpload, onAddPaymentDone, onAddStripeCheckout,
  onAddAssessment,
  hasWelcome,
}: FormCanvasProps) {

  const initNodes = useMemo(() => buildRFNodes(nodes, selectedId, positions), [])
  const initEdges = useMemo(() => buildRFEdges(nodes), [])

  const [rfNodes, setRfNodes, onRFNodesChange] = useNodesState(initNodes)
  const [rfEdges, setRfEdges, onRFEdgesChange] = useEdgesState(initEdges)

  // Stable ref so handleNodeDragStop always reads the latest rfNodes without
  // needing rfNodes in its dependency array (which would cause a new handler
  // on every position update and break React Flow's drag tracking).
  const rfNodesRef = useRef(rfNodes)
  useEffect(() => { rfNodesRef.current = rfNodes }, [rfNodes])

  // Once nodes are populated, save ALL current positions so auto-layout
  // positions survive navigation even if the user never explicitly drags.
  const savedInitialRef = useRef(false)
  useEffect(() => {
    if (rfNodes.length === 0 || savedInitialRef.current) return
    savedInitialRef.current = true
    const pos: CanvasPositions = {}
    rfNodes.forEach(n => { pos[n.id] = n.position })
    onPositionsChange(pos)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rfNodes])

  // Sync when form nodes or selection change
  useEffect(() => {
    setRfNodes(prev => {
      const currentPos: CanvasPositions = {}
      prev.forEach(n => { currentPos[n.id] = n.position })
      const merged = { ...positions, ...currentPos }
      return buildRFNodes(nodes, selectedId, merged)
    })
    setRfEdges(buildRFEdges(nodes))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodes, selectedId])

  // Save ALL node positions on drag stop — not just the dragged node merged
  // with `positions`. That old pattern only saved previously-dragged nodes:
  // on the very first drag positions={}, so all other nodes lost their places.
  // O React Flow entrega o evento DOM nativo aqui (MouseEvent | TouchEvent), não
  // o evento sintético do React — por isso a assinatura difere de onNodeClick.
  const handleNodeDragStop = useCallback((_: MouseEvent | TouchEvent, _node: Node) => {
    const pos: CanvasPositions = {}
    rfNodesRef.current.forEach(n => { pos[n.id] = n.position })
    onPositionsChange(pos)
  }, [onPositionsChange])

  const handleNodeClick = useCallback((_: React.MouseEvent, node: Node) => {
    if (node.type === 'terminalNode') return
    onSelect(node.id)
  }, [onSelect])

  const handlePaneClick = useCallback(() => {
    onSelect(null)
  }, [onSelect])

  // Create a new connection by dragging from a handle to a node
  const handleConnect = useCallback((connection: Connection) => {
    const { source, sourceHandle, target } = connection
    if (!source || !target || !sourceHandle || sourceHandle === 'seq') return

    const sourceNode = nodes.find(n => n.id === source)
    if (!sourceNode) return

    const ifOption = sourceHandle.startsWith('opt::') ? sourceHandle.slice(5) : ''

    // Update or create the logicJump
    const existing = sourceNode.logicJumps.find(j => j.ifOption === ifOption)
    const newJumps: LogicJump[] = existing
      ? sourceNode.logicJumps.map(j =>
          j.ifOption === ifOption ? { ...j, jumpToNodeId: target } : j,
        )
      : [...sourceNode.logicJumps, { id: uid(), ifOption, jumpToNodeId: target }]

    onChange(nodes.map(n => n.id === source ? { ...sourceNode, logicJumps: newJumps } : n))
  }, [nodes, onChange])

  // Delete an edge → remove the corresponding logicJump
  const handleEdgesChange = useCallback((changes: EdgeChange[]) => {
    onRFEdgesChange(changes)

    const removals = changes.filter(c => c.type === 'remove')
    if (removals.length === 0) return

    let updated = nodes
    for (const change of removals) {
      if (change.type !== 'remove') continue
      const edge = rfEdges.find(e => e.id === change.id)
      if (!edge?.data) continue
      const { nodeId, jumpId } = edge.data as { nodeId: string; jumpId: string }
      if (!nodeId || !jumpId) continue
      updated = updated.map(n =>
        n.id === nodeId
          ? { ...n, logicJumps: n.logicJumps.filter(j => j.id !== jumpId) }
          : n,
      )
    }
    if (updated !== nodes) onChange(updated)
  }, [nodes, onChange, rfEdges, onRFEdgesChange])

  const toolBtn = (
    onClick: () => void,
    label: string,
    color: string,
    disabled = false,
  ) => (
    <button
      key={label}
      onClick={onClick}
      disabled={disabled}
      title={label}
      style={{
        padding:    '5px 10px',
        borderRadius: 6,
        fontSize:   13,
        fontWeight: 600,
        color:      disabled ? 'rgba(var(--tint), 0.2)' : color,
        background: disabled ? 'rgba(var(--tint), 0.03)' : `${alfa(color, 7)}`,
        border:     `1px solid ${disabled ? 'rgba(var(--tint), 0.06)' : `${alfa(color, 16)}`}`,
        cursor:     disabled ? 'not-allowed' : 'pointer',
        whiteSpace: 'nowrap',
        transition: 'all 0.15s',
      }}>
      {label}
    </button>
  )

  return (
    <div style={{ width: '100%', height: '100%', background: 'var(--campo)' }}>
      <style>{`
        .react-flow__attribution { display: none; }
        .react-flow__handle { opacity: 0; transition: opacity 0.15s; }
        .react-flow__node:hover .react-flow__handle,
        .react-flow__node.selected .react-flow__handle { opacity: 1; }
        .react-flow__handle-right { opacity: 0.6 !important; }
        .react-flow__node:hover .react-flow__handle-right,
        .react-flow__node.selected .react-flow__handle-right { opacity: 1 !important; }
        .react-flow__edge.selected .react-flow__edge-path { stroke-width: 2.5 !important; }
        .react-flow__edge-path { cursor: pointer; }
        .react-flow__controls button {
          background: var(--superficie);
          border-color: rgba(var(--tint), 0.09);
          color: rgba(var(--tint), 0.5);
        }
        .react-flow__controls button:hover { background: var(--superficie-2); }
        .react-flow__controls button svg { fill: rgba(var(--tint), 0.6); }
        .react-flow__minimap { background: var(--superficie); border: 1px solid rgba(var(--tint), 0.08); border-radius: 8px; }
        .react-flow__minimap-mask { fill: rgba(0,0,0,0.4); }
        .react-flow__edge-label { pointer-events: none; }
      `}</style>

      <ReactFlow
        nodes={rfNodes}
        edges={rfEdges}
        onNodesChange={onRFNodesChange}
        onEdgesChange={handleEdgesChange}
        onConnect={handleConnect}
        onNodeDragStop={handleNodeDragStop}
        onNodeClick={handleNodeClick}
        onPaneClick={handlePaneClick}
        nodeTypes={NODE_TYPES}
        fitView
        fitViewOptions={{ padding: 0.2, maxZoom: 1 }}
        deleteKeyCode={['Backspace', 'Delete']}
        minZoom={0.25}
        maxZoom={2}
        proOptions={{ hideAttribution: true }}
        style={{ background: 'var(--campo)' }}
      >
        <Background variant={BackgroundVariant.Dots} gap={24} size={1} color="rgba(var(--tint), 0.06)" />
        <Controls style={{ bottom: 16, left: 16 }} showInteractive={false} />
        <MiniMap
          style={{ bottom: 16, right: 16 }}
          nodeColor={n => {
            if (n.type === 'terminalNode') return (n.data as { type: string }).type === 'end' ? 'var(--ok)' : 'var(--erro)'
            const nodeData = n.data as FlowNodeData
            return TYPE_META[nodeData.node?.type]?.color ?? 'var(--laranja-texto)'
          }}
          maskColor="rgba(0,0,0,0.55)"
        />

        {/* Floating toolbar at top */}
        <Panel position="top-center">
          <div style={{
            display:        'flex',
            alignItems:     'center',
            gap:            6,
            padding:        '6px 10px',
            background:     'var(--superficie)',
            border:         '1px solid rgba(var(--tint), 0.09)',
            borderRadius:   10,
            boxShadow:      '0 4px 20px rgba(0,0,0,0.5)',
            backdropFilter: 'blur(8px)',
            flexWrap:       'wrap',
          }}>
            {toolBtn(onAddNode,          '+ Pergunta',    'var(--laranja-acao)')}
            {toolBtn(onAddWelcome,       '+ Intro',       'var(--laranja-acao)', hasWelcome)}
            {toolBtn(onAddThankyou,      '+ Final',       'var(--ok)')}
            <div style={{ width: 1, height: 18, background: 'rgba(var(--tint), 0.08)', margin: '0 2px' }} />
            {toolBtn(onAddBankDeposit,   '+ Depósito',    'var(--info)')}
            {toolBtn(onAddReceiptUpload, '+ Comprovante', 'var(--cat-roxo)')}
            {toolBtn(onAddPaymentDone,   '+ Dinheiro',    'var(--ok)')}
            {toolBtn(onAddStripeCheckout,'+ Cartão',      'var(--cat-roxo)')}
            <div style={{ width: 1, height: 18, background: 'rgba(var(--tint), 0.08)', margin: '0 2px' }} />
            {toolBtn(onAddAssessment,    '+ Avaliação',   'var(--ok)')}
          </div>
        </Panel>

        {/* Legend */}
        <Panel position="top-left">
          <div style={{
            padding:      '6px 10px',
            background:   'var(--superficie)',
            border:       '1px solid rgba(var(--tint), 0.07)',
            borderRadius: 8,
            fontSize:     13,
            color:        'var(--texto-mute)',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 3 }}>
              <svg width="20" height="8"><line x1="0" y1="4" x2="20" y2="4" stroke="rgba(var(--tint), 0.25)" strokeWidth="1.5"/></svg>
              Fluxo padrão
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 3 }}>
              <svg width="20" height="8"><line x1="0" y1="4" x2="20" y2="4" stroke="var(--laranja-acao)" strokeWidth="1.5"/></svg>
              Lógica condicional
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, color: 'var(--texto-mute)', fontSize: 13 }}>
              Puxe ● para conectar · Selecione seta + Delete para apagar
            </div>
          </div>
        </Panel>
      </ReactFlow>
    </div>
  )
}
