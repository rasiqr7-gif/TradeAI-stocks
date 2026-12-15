export const DECISION_TREE = [
 {
  "id": "news",
  "question": "Is there earnings or major company news due today?",
  "hint": "Check the company's announcements and results calendar.",
  "type": "single",
  "hardStop": true,
  "options": [
   {
    "label": "No news due",
    "value": "clear",
    "safe": true
   },
   {
    "label": "News or results due — stop",
    "value": "news",
    "safe": false
   }
  ]
 },
 {
  "id": "bias",
  "question": "What did the last daily candle do?",
  "hint": "Compare yesterday's close with the day before.",
  "type": "single",
  "hardStop": true,
  "options": [
   {
    "label": "Closed above the previous day's high → Bullish",
    "value": "bullish_above",
    "safe": true
   },
   {
    "label": "Closed below the previous day's low → Bearish",
    "value": "bearish_below",
    "safe": true
   },
   {
    "label": "Broke above the high but closed back under → Bearish",
    "value": "bearish_fail",
    "safe": true
   },
   {
    "label": "Broke below the low but closed back over → Bullish",
    "value": "bullish_fail",
    "safe": true
   },
   {
    "label": "Broke both sides, closed above the high → Bullish",
    "value": "both_bullish",
    "safe": true
   },
   {
    "label": "Broke both sides, closed below the low → Bearish",
    "value": "both_bearish",
    "safe": true
   },
   {
    "label": "Closed inside the previous range → No view",
    "value": "inside",
    "safe": false
   }
  ]
 },
 {
  "id": "scenario",
  "question": "How did the stock open today?",
  "hint": "Compare today's open with yesterday's high, low and midpoint.",
  "type": "scenario",
  "hardStop": true
 },
 {
  "id": "poi_zone",
  "question": "How far has price pulled back into your buy or sell zone?",
  "hint": "Measure the pullback of the last clear move.",
  "type": "single",
  "hardStop": false,
  "options": [
   {
    "label": "Deep pullback (about 62–79%)",
    "value": "golden",
    "probability": "high"
   },
   {
    "label": "Half pullback (about 50%)",
    "value": "at_50",
    "probability": "medium"
   },
   {
    "label": "Shallow pullback, chasing price",
    "value": "above_50",
    "probability": "none",
    "safe": false
   }
  ]
 },
 {
  "id": "liquidity",
  "question": "Is your stop loss at a sensible level?",
  "hint": "It should sit beyond a clear support or resistance.",
  "type": "single",
  "hardStop": false,
  "options": [
   {
    "label": "Beyond clear support or resistance",
    "value": "clean",
    "probability": "high"
   },
   {
    "label": "Slightly exposed, but the trend is strong",
    "value": "ob_justifies",
    "probability": "medium"
   },
   {
    "label": "Exposed with no reason to hold",
    "value": "liq_block",
    "probability": "none",
    "safe": false
   }
  ]
 },
 {
  "id": "opposing_fvg",
  "question": "Is there strong resistance or support before your target?",
  "hint": "Resistance if buying, support if selling.",
  "type": "single",
  "hardStop": false,
  "options": [
   {
    "label": "Path is clear",
    "value": "none",
    "probability": "high"
   },
   {
    "label": "Level already broken with a close",
    "value": "disrespected",
    "probability": "high"
   },
   {
    "label": "Level is holding",
    "value": "respected",
    "probability": "none",
    "safe": false
   }
  ]
 },
 {
  "id": "crt",
  "question": "Has the 1-hour candle confirmed your setup?",
  "hint": "Wait for the candle to close.",
  "type": "single",
  "hardStop": true,
  "options": [
   {
    "label": "Yes, closed in my direction",
    "value": "confirmed",
    "safe": true
   },
   {
    "label": "Touched the level but did not close well",
    "value": "no_close",
    "safe": false
   },
   {
    "label": "Not formed yet",
    "value": "not_yet",
    "safe": false
   }
  ]
 },
 {
  "id": "cisd",
  "question": "Does volume support the entry?",
  "hint": "Compare with the average volume for this time of day.",
  "type": "single",
  "hardStop": true,
  "options": [
   {
    "label": "Yes, above average volume",
    "value": "confirmed",
    "safe": true
   },
   {
    "label": "No, volume is weak",
    "value": "not_yet",
    "safe": false
   }
  ]
 },
 {
  "id": "rr",
  "question": "What is your planned Risk to Reward?",
  "hint": "Entry to stop is risk; entry to target is reward.",
  "type": "rr_input",
  "hardStop": true
 },
 {
  "id": "liq_strength",
  "question": "How clear is your target?",
  "hint": "A major high or low is stronger than a minor one.",
  "type": "liq_strength",
  "hardStop": false,
  "options": [
   {
    "label": "Major level (weekly high or low)",
    "value": "strong",
    "probability": "high"
   },
   {
    "label": "Minor intraday level",
    "value": "internal",
    "probability": "medium"
   },
   {
    "label": "No clear target",
    "value": "none",
    "probability": "none",
    "safe": false
   }
  ]
 }
]

export const HARD_STOP_MESSAGES = {
 "news": {
  "title": "NEWS DUE",
  "body": "Results and company news can gap the price past your stop. Stand aside."
 },
 "bias": {
  "title": "NO VIEW",
  "body": "The stock closed inside its range. Wait for direction."
 },
 "scenario": {
  "title": "NO VALID SCENARIO",
  "body": "The open does not support your direction."
 },
 "poi_zone": {
  "title": "CHASING PRICE",
  "body": "Wait for a proper pullback."
 },
 "liquidity": {
  "title": "WEAK STOP",
  "body": "Your stop has no level protecting it."
 },
 "opposing_fvg": {
  "title": "LEVEL IN THE WAY",
  "body": "Price is likely to turn before your target."
 },
 "crt": {
  "title": "NOT CONFIRMED",
  "body": "Wait for the 1-hour close."
 },
 "cisd": {
  "title": "WEAK VOLUME",
  "body": "Without volume the move may fail."
 },
 "rr_low": {
  "title": "RR BELOW 2",
  "body": "The reward does not justify the risk."
 },
 "liq_strength": {
  "title": "NO CLEAR TARGET",
  "body": "Know where you will take profit before entering."
 }
}
