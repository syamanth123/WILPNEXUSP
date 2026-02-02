import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { title, description, subject, category, doubtId, includeResponses } = await req.json();
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    
    if (!LOVABLE_API_KEY) {
      throw new Error("LOVABLE_API_KEY is not configured");
    }

    console.log("Summarizing doubt:", title);

    // Fetch related data if requested
    let responsesContext = "";
    let similarDoubtsContext = "";

    if (SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY) {
      const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

      // Fetch responses for this doubt if we have an ID
      if (doubtId && includeResponses) {
        const { data: responses } = await supabase
          .from('responses')
          .select('content, responder_name, responder_type, is_faculty_verified')
          .eq('doubt_id', doubtId)
          .order('created_at', { ascending: true })
          .limit(10);

        if (responses && responses.length > 0) {
          responsesContext = `\n\nExisting Responses (${responses.length}):\n${responses.map((r, i) => 
            `${i + 1}. [${r.responder_type}${r.is_faculty_verified ? ' ✓ Verified' : ''}] ${r.responder_name}: ${r.content.substring(0, 200)}...`
          ).join('\n')}`;
        }
      }

      // Fetch similar doubts by subject and category
      const { data: similarDoubts } = await supabase
        .from('doubts')
        .select('title, status, response_count')
        .eq('subject', subject)
        .neq('id', doubtId || '')
        .order('response_count', { ascending: false })
        .limit(5);

      if (similarDoubts && similarDoubts.length > 0) {
        similarDoubtsContext = `\n\nSimilar Questions in ${subject}:\n${similarDoubts.map((d, i) => 
          `${i + 1}. "${d.title}" - ${d.status}, ${d.response_count} responses`
        ).join('\n')}`;
      }
    }

    const userContent = `Subject: ${subject}
Category: ${category}

Question Title: ${title}

Full Description: ${description}${responsesContext}${similarDoubtsContext}`;

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          { 
            role: "system", 
            content: `You are an AI assistant helping faculty members quickly understand student doubts at BITS Pilani WILP.

Given a student's question and context, provide:
1. **Key Issue**: A 1-2 sentence summary of the core problem
2. **Topic Area**: The specific topic/concept being asked about
3. **Suggested Approach**: A brief hint for how faculty might address this (1-2 sentences)
${responsesContext ? '\n4. **Response Summary**: Brief overview of existing responses and their quality' : ''}
${similarDoubtsContext ? '\n5. **Related Questions**: Note any similar questions that could be addressed together' : ''}

Keep the summary concise and actionable. Use markdown formatting.`
          },
          {
            role: "user",
            content: userContent
          }
        ],
        stream: false,
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(JSON.stringify({ error: "Rate limits exceeded, please try again later." }), {
          status: 429,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (response.status === 402) {
        return new Response(JSON.stringify({ error: "Payment required, please add funds to your Lovable AI workspace." }), {
          status: 402,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const errorText = await response.text();
      console.error("AI gateway error:", response.status, errorText);
      return new Response(JSON.stringify({ error: "AI gateway error" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const data = await response.json();
    const summary = data.choices?.[0]?.message?.content || "Unable to generate summary";

    console.log("Summary generated successfully");

    return new Response(JSON.stringify({ summary }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("Summarize error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});