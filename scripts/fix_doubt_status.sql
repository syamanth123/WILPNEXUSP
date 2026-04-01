-- Fix: doubts that have responses should not remain "open/unanswered"
-- Run this against your PostgreSQL DB (doubt_clearing.db connection in your backend).
UPDATE doubts
SET status = 'answered',
    updated_at = NOW()
WHERE (status = 'open' OR status = 'unanswered' OR status = 'pending')
  AND COALESCE(response_count, 0) > 0;
