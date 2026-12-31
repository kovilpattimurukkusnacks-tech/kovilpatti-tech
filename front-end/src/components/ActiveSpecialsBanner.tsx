import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Box, ButtonBase } from '@mui/material'
import StarIcon from '@mui/icons-material/Star'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import { useActiveSpecials } from '../hooks/useStockRequests'
import { useApp } from '../context/AppContext'
import { formatSpecialLabel } from '../utils/formatSpecialLabel'

/**
 * Sticky banner listing every un-received Special Request in scope.
 * Client req (06-Jul-2026): the shop declares specialness on the review
 * step; from that moment until the shop confirms Received, the flag
 * needs to be persistently visible across shop / inv / admin so the
 * request can't get forgotten in the queue.
 *
 * Mount inside each role's layout, above <Outlet /> — it renders nothing
 * when the caller's scope has no active specials, so a normal working
 * day is uncluttered.
 *
 * Scope is server-side:
 *   • ShopUser  → own shop's specials
 *   • Inventory → own godown's specials
 *   • Admin     → tenant-wide
 *
 * Collapsed to a one-line status summary by default (31-Dec-2026, client
 * req): with 38 open specials the chips filled the screen and hid the
 * request being packed. "View all" opens the chips in a height-capped,
 * scrollable panel.
 *
 * Row click → jumps to the request detail page under the caller's role
 * prefix so the row opens the right detail (shop vs inventory vs admin
 * detail pages read the same DTO but live at different routes).
 */
export function ActiveSpecialsBanner() {
  const { data, isLoading } = useActiveSpecials()
  const { currentUser } = useApp()
  const [expanded, setExpanded] = useState(false)

  // Detail-page prefix per role. Kept in the component (not the hook)
  // because the same data set gets rendered under three different route
  // trees — banner needs to know where THIS user opens a request.
  const detailPrefix = useMemo(() => {
    switch (currentUser?.role) {
      case 'Admin':     return '/admin/requests'
      case 'Inventory': return '/inventory/requests'
      case 'ShopUser':  return '/shop/requests'
      default:          return '/shop/requests'
    }
  }, [currentUser?.role])

  // Still-to-act-on statuses first, Dispatched last. Array.sort is stable,
  // so the server's oldest-first order holds within each status.
  const sorted = useMemo(
    () => [...(data ?? [])].sort((a, b) => statusRank(a.status) - statusRank(b.status)),
    [data],
  )

  const statusCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const s of sorted) counts.set(s.status, (counts.get(s.status) ?? 0) + 1)
    return [...counts]
  }, [sorted])

  if (isLoading) return null
  if (!data || data.length === 0) return null

  return (
    <Box
      sx={{
        position: 'sticky',
        top: 0,
        zIndex: 8,
        bgcolor: '#FFE0B2',
        borderBottom: '2px solid #E8A758',
        px: { xs: 1.5, sm: 2 },
        py: 1,
        display: 'flex',
        alignItems: 'center',
        columnGap: 1.25,
        rowGap: 0.5,
        flexWrap: 'wrap',
        // Soft shadow anchors the sticky strip visually when content
        // scrolls beneath it.
        boxShadow: '0 2px 4px rgba(124, 74, 0, 0.15)',
      }}
    >
      <StarIcon fontSize="small" sx={{ color: '#7C4A00' }} />
      <Box sx={{ fontWeight: 800, fontSize: 13, color: '#7C4A00', letterSpacing: 0.3 }}>
        {data.length} Special Request{data.length === 1 ? '' : 's'} open
      </Box>
      {statusCounts.map(([status, count]) => (
        <Box
          key={status}
          component="span"
          sx={{ fontWeight: 700, fontSize: 12, color: statusColor(status) }}
        >
          · {count} {status}
        </Box>
      ))}
      <ButtonBase
        onClick={() => setExpanded(v => !v)}
        aria-expanded={expanded}
        aria-controls="active-specials-list"
        sx={{
          ml: 'auto',
          px: 1,
          py: 0.25,
          borderRadius: 1,
          fontWeight: 700,
          fontSize: 12,
          color: '#7C4A00',
          '&:hover': { bgcolor: '#FFE9A6' },
          '&.Mui-focusVisible': { outline: '2px solid #7C4A00' },
        }}
      >
        {expanded ? 'Hide' : 'View all'}
        <ExpandMoreIcon
          fontSize="small"
          sx={{ transform: expanded ? 'rotate(180deg)' : 'none', transition: 'transform 150ms' }}
        />
      </ButtonBase>
      <Box
        id="active-specials-list"
        sx={{
          display: expanded ? 'flex' : 'none',
          flexBasis: '100%',
          minWidth: 0,
          gap: 0.75,
          flexWrap: 'wrap',
          // Capped so the sticky strip can never cover the page again,
          // however many specials are open.
          maxHeight: 'min(200px, 40vh)',
          overflowY: 'auto',
        }}
      >
        {sorted.map(s => (
          <Link
            key={s.id}
            to={`${detailPrefix}/${s.id}`}
            onClick={() => setExpanded(false)}
            style={{ textDecoration: 'none' }}
          >
            <Box
              sx={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 0.5,
                px: 1,
                py: 0.25,
                borderRadius: 1,
                // Warm cream (client pick 06-Jul-2026) — softer against the
                // amber strip than pure white. Hover deepens toward saffron.
                bgcolor: '#FFF8DC',
                border: '1px solid #E8A758',
                fontSize: 12,
                color: '#1F1F1F',
                cursor: 'pointer',
                '&:hover': { bgcolor: '#FFE9A6' },
              }}
            >
              <Box component="span" sx={{ fontWeight: 700, color: '#7C4A00' }}>
                {s.code}
              </Box>
              {/* Shop code identifies WHICH shop for inv+admin — for a
                  shop user this is always their own, but keeping it
                  keeps the component role-agnostic and the extra chars
                  don't clutter at this font size. */}
              <Box component="span" sx={{ color: '#1F1F1F99' }}>· {s.shopCode}</Box>
              {s.specialLabel && (
                <Box
                  component="span"
                  sx={{
                    fontStyle: 'italic',
                    maxWidth: 180,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    // Italic glyphs lean past their advance width; with
                    // overflow:hidden the last letter's slant gets clipped
                    // ("GURU" → "GURL"). A little right padding gives the
                    // overhang room inside the clip box.
                    pr: '3px',
                  }}
                  title={formatSpecialLabel(s.specialLabel)}
                >
                  · {formatSpecialLabel(s.specialLabel)}
                </Box>
              )}
              <Box
                component="span"
                sx={{
                  fontWeight: 700,
                  fontSize: 10,
                  color: statusColor(s.status),
                  textTransform: 'uppercase',
                  letterSpacing: 0.5,
                }}
              >
                · {s.status}
              </Box>
            </Box>
          </Link>
        ))}
      </Box>
    </Box>
  )
}

// Banner order: what still needs action first, Dispatched (only awaiting the
// shop's Received) last. Unknown statuses sit just ahead of Dispatched.
function statusRank(status: string): number {
  switch (status) {
    case 'Pending':    return 0
    case 'Approved':   return 1
    case 'On-Hold':    return 2
    case 'Dispatched': return 4
    default:           return 3
  }
}

// Amber-family tints per lifecycle stage. Match the STATUS_COLOR mapping
// used on the list pages so a Pending special reads the same on the
// banner as it does on its list row.
function statusColor(status: string): string {
  switch (status) {
    case 'Pending':    return '#E65100'
    case 'Approved':   return '#0277BD'
    case 'Dispatched': return '#2E7D32'
    case 'On-Hold':    return '#546E7A'  // blue-grey "parked" — matches STATUS_CHIP_SX
    default:           return '#7C4A00'
  }
}
