# KB Webhook Integration (n8n + WILP Nexus AI Tutor)

## Overview
This document describes how Knowledge Base (KB) search is integrated end-to-end:

- Frontend button action: Search Knowledge Base
- Backend endpoint: /ai-tutor/search-kb
- n8n webhook call for KB retrieval
- Unified safe response handling (success, no-match, unavailable)

General AI tutor flow remains unchanged and default; KB is a secondary explicit action.

## Webhook URL Modes
Use different n8n URLs depending on lifecycle stage:

- /webhook-test: for testing/editing workflows before publish
- /webhook: for published production workflows

Example for this project:

- Test URL: https://wilp-nexus.app.n8n.cloud/webhook-test/tutor-kb
- Production URL: https://wilp-nexus.app.n8n.cloud/webhook/tutor-kb

## Environment Variables
Configure backend environment with this priority:

1. N8N_TUTOR_KB_WEBHOOK
2. N8N_TUTOR_WEBHOOK (fallback)

Recommended entries in backend/.env:

```env
# KB webhook priority:
# 1) N8N_TUTOR_KB_WEBHOOK
# 2) N8N_TUTOR_WEBHOOK (fallback)
N8N_TUTOR_KB_WEBHOOK=https://wilp-nexus.app.n8n.cloud/webhook-test/tutor-kb
N8N_TUTOR_WEBHOOK=https://wilp-nexus.app.n8n.cloud/webhook/tutor
```

For production, set N8N_TUTOR_KB_WEBHOOK to the published URL:

```env
N8N_TUTOR_KB_WEBHOOK=https://wilp-nexus.app.n8n.cloud/webhook/tutor-kb
```

## Backend Restart Steps
After changing environment variables, restart backend so new values are loaded.

PowerShell example:

```powershell
Set-Location C:\Users\rupad\OneDrive\Pictures\wilp_proj\WILP-NEXUS\backend
# stop existing backend process, then start again
npm run start:dev
```

If running with a process manager or container, restart that service/container instead.

## Request Payload (Backend -> n8n)
The backend sends this payload to the KB webhook:

```json
{
  "question": "Explain Laplace transform",
  "userId": "student@example.com",
  "chatId": "chat-123",
  "filters": {
    "subject": "mathematics",
    "chapter": "module-1",
    "subtopic": "laplace",
    "fileIds": ["kb-1", "kb-2"]
  }
}
```

Optional fields may be omitted when unavailable.

## Unified Backend Response Contract
All n8n response variants are normalized by backend into one safe format.

### Success
```json
{
  "success": true,
  "answer": "Laplace transform converts a time-domain function to the s-domain...",
  "matches": [
    {
      "title": "Module 1 Notes.pdf",
      "snippet": "Laplace transform is defined as...",
      "page": 3,
      "sourceType": "pdf"
    }
  ],
  "message": "Knowledge base result found"
}
```

### No Match
```json
{
  "success": false,
  "answer": "",
  "matches": [],
  "message": "No relevant knowledge base content found."
}
```

### Failure / Webhook Down
```json
{
  "success": false,
  "answer": "",
  "matches": [],
  "message": "Knowledge base is currently unavailable."
}
```

Handled webhook errors should not surface as backend HTTP 500 in normal KB flow.

## n8n Workflow Structure
Recommended n8n workflow shape:

1. Webhook
2. Code (or Function) node for retrieval/mapping
3. Respond to Webhook

This ensures deterministic API output back to backend/frontend.

## Quick Verification Checklist
- Test mode uses /webhook-test URL
- Production mode uses /webhook URL
- If webhook is missing/down, safe unavailable response is returned
- If no relevant docs found, no-match response is returned
- If docs match, grounded answer + references are returned
