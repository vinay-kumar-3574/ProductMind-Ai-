/**
 * ProductMind AI — Shared SSE Streaming Client
 * Parses Server-Sent Events (event: ... / data: ...) over authenticated fetch() streams.
 */

import { apiClient, getAuthToken } from './apiClient'

/**
 * Posts JSON to an SSE endpoint and invokes `onEvent(eventName, payload)` for each event.
 */
export async function streamSsePost(endpoint, body, { onEvent, timeout = 95000, signal } = {}) {
  const baseUrl = (apiClient.getBaseUrl() || '').replace(/\/+$/, '')
  const url = `${baseUrl}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`
  const token = getAuthToken()

  const controller = new AbortController()
  const timerId = timeout > 0 ? setTimeout(() => controller.abort(), timeout) : null
  if (signal) {
    if (signal.aborted) controller.abort()
    else signal.addEventListener('abort', () => controller.abort(), { once: true })
  }

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    })

    if (!response.ok) {
      let msg = `HTTP ${response.status}: ${response.statusText}`
      try {
        const errJson = await response.json()
        if (typeof errJson?.detail === 'string') msg = errJson.detail
        else if (errJson?.message) msg = errJson.message
      } catch {
        // ignore non-json body
      }
      const err = new Error(msg)
      err.status = response.status
      throw err
    }

    if (!response.body || typeof response.body.getReader !== 'function') {
      throw new Error('ReadableStream is not supported in this environment')
    }

    const reader = response.body.getReader()
    const decoder = new TextDecoder('utf-8')
    let buffer = ''

    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      buffer = buffer.replace(/\r\n/g, '\n')

      let boundaryIndex = buffer.indexOf('\n\n')
      while (boundaryIndex !== -1) {
        const rawBlock = buffer.slice(0, boundaryIndex)
        buffer = buffer.slice(boundaryIndex + 2)
        boundaryIndex = buffer.indexOf('\n\n')

        if (!rawBlock.trim()) continue
        let eventName = 'message'
        const dataLines = []
        for (const line of rawBlock.split('\n')) {
          if (line.startsWith('event:')) {
            eventName = line.slice(6).trim()
          } else if (line.startsWith('data:')) {
            dataLines.push(line.slice(5).trimStart())
          }
        }
        if (dataLines.length === 0) continue
        const rawData = dataLines.join('\n')
        let parsed = rawData
        try {
          parsed = JSON.parse(rawData)
        } catch {
          // leave as raw string
        }
        if (onEvent) {
          onEvent(eventName, parsed)
        }
      }
    }
  } finally {
    if (timerId) clearTimeout(timerId)
  }
}
