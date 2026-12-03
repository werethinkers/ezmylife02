-- ai-face-generator now runs on the image engine (ai-app, same cost as image-creator)
-- instead of the browser-only ImageBeautify screen. Update its existing tool_pricing row
-- (originally 4 credits, is_image = false) to 31 credits / ₹3.80 / is_image = true.
INSERT INTO public.tool_pricing (tool_id, cost_inr, credit_cost, is_image)
VALUES ('ai-face-generator', 3.80, 31, true)
ON CONFLICT (tool_id) DO UPDATE
SET cost_inr = EXCLUDED.cost_inr,
    credit_cost = EXCLUDED.credit_cost,
    is_image = EXCLUDED.is_image,
    updated_at = now();
