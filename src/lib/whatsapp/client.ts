export interface WhatsAppDispatchResult {
     to: string;
     mode: 'live' | 'sandbox';
     delivered: boolean;
     messageId?: string;
     error?: string;
}

/**
 * Sends an approved Meta WhatsApp Utility Template when META_WA_* keys are set.
 * Falls back cleanly to sandbox mode during local dev / before Meta KYC clears.
 */
export async function sendWhatsAppTemplate(params: {
     to: string;
     templateName: string;
     bodyParams: string[];
     documentUrl?: string;
     documentFilename?: string;
     phoneNumberId?: string | null;
}): Promise<WhatsAppDispatchResult> {
     const accessToken = process.env.META_WA_ACCESS_TOKEN;
     const phoneId = params.phoneNumberId || process.env.META_WA_PHONE_NUMBER_ID;

     if (!accessToken || !phoneId) {
          console.info('[WhatsApp Sandbox]', {
               to: params.to,
               template: params.templateName,
               params: params.bodyParams,
               documentUrl: params.documentUrl ?? null,
          });
          return {
               to: params.to,
               mode: 'sandbox',
               delivered: true,
               messageId: `sandbox_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          };
     }

     const components: Record<string, unknown>[] = [];

     if (params.documentUrl) {
          components.push({
               type: 'header',
               parameters: [
                    {
                         type: 'document',
                         document: {
                              link: params.documentUrl,
                              filename: params.documentFilename || 'document.pdf',
                         },
                    },
               ],
          });
     }

     if (params.bodyParams.length > 0) {
          components.push({
               type: 'body',
               parameters: params.bodyParams.map((text) => ({ type: 'text', text })),
          });
     }

     try {
          const res = await fetch(
               `https://graph.facebook.com/v21.0/${phoneId}/messages`,
               {
                    method: 'POST',
                    headers: {
                         Authorization: `Bearer ${accessToken}`,
                         'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                         messaging_product: 'whatsapp',
                         to: params.to,
                         type: 'template',
                         template: {
                              name: params.templateName,
                              language: { code: 'en' },
                              components,
                         },
                    }),
               }
          );

          const data = await res.json();
          if (!res.ok) {
               return {
                    to: params.to,
                    mode: 'live',
                    delivered: false,
                    error: data?.error?.message || `Meta API HTTP ${res.status}`,
               };
          }

          return {
               to: params.to,
               mode: 'live',
               delivered: true,
               messageId: data?.messages?.[0]?.id,
          };
     } catch (err) {
          return {
               to: params.to,
               mode: 'live',
               delivered: false,
               error: err instanceof Error ? err.message : 'Network error',
          };
     }
}
