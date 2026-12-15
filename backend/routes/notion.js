const https = require('https')

const DATABASE_ID = '2acd46ccfbe081afa081d8edbd1a7a58'

function syncToNotion(trade, token) {
  return new Promise((resolve) => {
    if (!token) {
      console.log('Notion: No token')
      return resolve({ success: false })
    }

    let poi = []
    let execReview = []
    try { poi = JSON.parse(trade.poi || '[]') } catch {}
    try { execReview = JSON.parse(trade.execution_review || '[]') } catch {}

    const properties = {
      PAIR: { title: [{ text: { content: trade.pair || '' } }] },
      EXECUTION: { select: { name: trade.direction || 'BUY' } },
      BIAS: { select: { name: trade.bias || 'BULLISH' } },
      SESSION: { select: { name: trade.session || 'LONDON' } },
      LOT: { number: parseFloat(trade.lot) || 0 },
      PIPS: { number: parseFloat(trade.pips) || 0 },
      SL_PIPS: { number: parseFloat(trade.sl_pips) || 0 },
      PLANNED_RR: { number: parseFloat(trade.planned_rr) || 0 },
      NOTES: { rich_text: [{ text: { content: trade.notes || '' } }] },
      Date: { date: { start: trade.date || new Date().toISOString().split('T')[0] } }
    }

    if (poi.length > 0) properties.POI = { multi_select: poi.map(p => ({ name: p })) }
    if (execReview.length > 0) properties.EXECUTION_REVIEW = { multi_select: execReview.map(e => ({ name: e })) }

    const body = JSON.stringify({
      parent: { database_id: DATABASE_ID },
      properties
    })

    const options = {
      hostname: 'api.notion.com',
      path: '/v1/pages',
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
        'Notion-Version': '2022-06-28',
        'Content-Length': Buffer.byteLength(body)
      }
    }

    const req = https.request(options, (res) => {
      let data = ''
      res.on('data', chunk => data += chunk)
      res.on('end', () => {
        if (res.statusCode === 200 || res.statusCode === 201) {
          console.log('Notion sync success')
          resolve({ success: true })
        } else {
          console.error('Notion sync failed:', res.statusCode, data)
          resolve({ success: false, error: data })
        }
      })
    })

    req.on('error', (err) => {
      console.error('Notion sync error:', err.message)
      resolve({ success: false, error: err.message })
    })

    req.write(body)
    req.end()
  })
}

module.exports = { syncToNotion }