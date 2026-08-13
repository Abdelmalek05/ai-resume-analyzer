// Claude Sonnet 4 was deprecated and in its retirement window; Sonnet 5 is the
// same-tier successor, so cost and latency stay in the range this app expects.
// Note the response shape differs — Sonnet 4 returned `content` as a plain
// string, Sonnet 5 returns an array of blocks. `extractFeedbackText` handles both.
export const FEEDBACK_MODEL = "claude-sonnet-5";

export const AIResponseFormat = `
      interface Feedback {
      overallScore: number; //max 100
      ATS: {
        score: number; //rate based on ATS suitability
        tips: {
          type: "good" | "improve";
          tip: string; //give 3-4 tips
        }[];
      };
      toneAndStyle: {
        score: number; //max 100
        tips: {
          type: "good" | "improve";
          tip: string; //make it a short "title" for the actual explanation
          explanation: string; //explain in detail here
        }[]; //give 3-4 tips
      };
      content: {
        score: number; //max 100
        tips: {
          type: "good" | "improve";
          tip: string; //make it a short "title" for the actual explanation
          explanation: string; //explain in detail here
        }[]; //give 3-4 tips
      };
      structure: {
        score: number; //max 100
        tips: {
          type: "good" | "improve";
          tip: string; //make it a short "title" for the actual explanation
          explanation: string; //explain in detail here
        }[]; //give 3-4 tips
      };
      skills: {
        score: number; //max 100
        tips: {
          type: "good" | "improve";
          tip: string; //make it a short "title" for the actual explanation
          explanation: string; //explain in detail here
        }[]; //give 3-4 tips
      };
    }`;

export const prepareInstructions = ({
  jobTitle,
  jobDescription,
  resumeText,
  strict = false,
}: {
  jobTitle: string;
  jobDescription: string;
  resumeText: string;
  strict?: boolean;
}) => {
  const strictnessNote = strict
    ? `\nIMPORTANT: A previous response could not be parsed. Return ONLY the JSON object — no markdown fences, no commentary, no leading or trailing text. The first character of your response must be "{" and the last must be "}".\n`
    : "";

  return `You are an expert in ATS (Applicant Tracking System) analysis and resume review. Analyze the resume below against the role below and return structured feedback.

Be honest. Score low if the resume is weak — the goal is to help the candidate improve, not flatter them. Use the job description (if provided) to tailor your feedback.

Job title: ${jobTitle || "(not specified)"}
Job description: ${jobDescription || "(not provided)"}

The resume text was extracted from a PDF, so spacing and column order may be imperfect — judge the content, and only call out formatting when something clearly would not survive ATS parsing.

RESUME:
"""
${resumeText}
"""
${strictnessNote}
OUTPUT RULES:
- Return EXACTLY one JSON object that matches the schema below.
- No markdown code fences (no \`\`\`json, no \`\`\`).
- No prose before or after the JSON.
- The response must start with "{" and end with "}".
- Every \`score\` is an integer 0-100.
- Every \`tips\` array contains 3-4 items.
- \`type\` is exactly \`"good"\` (a strength) or \`"improve"\` (a weakness).

Schema:
${AIResponseFormat}`;
};