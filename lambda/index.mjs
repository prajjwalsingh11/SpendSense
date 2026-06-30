import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand, QueryCommand, ScanCommand, DeleteCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { S3Client, GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { BedrockRuntimeClient, InvokeModelCommand } from "@aws-sdk/client-bedrock-runtime";

const docClient = DynamoDBDocumentClient.from(new DynamoDBClient({ region: "ap-south-1" }));
const s3Client = new S3Client({ region: "ap-south-1" });
const bedrockClient = new BedrockRuntimeClient({ region: "us-east-1" });

const BUCKET = "spendsense-receipts";
const TX_TABLE = "SpendSense_Transactions";
const BUDGET_TABLE = "SpendSense_Budgets";
const ACCOUNTS_TABLE = "SpendSense_Accounts";
const CATEGORIES_TABLE = "SpendSense_Categories";

const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "OPTIONS,POST,GET,DELETE,PUT",
    "Access-Control-Allow-Headers": "Content-Type"
};

const ok = (data) => ({ statusCode: 200, headers, body: JSON.stringify(data) });
const err = (msg, code = 500) => ({ statusCode: code, headers, body: JSON.stringify({ error: msg }) });

// Auto-categorize using Bedrock
const categorizeEntry = async (description) => {
    const categories = ['food', 'transport', 'rent', 'entertainment', 'health', 'shopping', 'bills', 'savings', 'sip', 'salary', 'other'];
    const prompt = `Categorize this expense/income into exactly one category. Description: "${description}". Categories: ${categories.join(', ')}. Reply with ONLY the category id, nothing else.`;
    try {
        const response = await bedrockClient.send(new InvokeModelCommand({
            modelId: "us.amazon.nova-micro-v1:0",
            contentType: "application/json",
            accept: "application/json",
            body: JSON.stringify({
                messages: [{ role: "user", content: [{ text: prompt }] }],
                inferenceConfig: { temperature: 0, maxTokens: 10 }
            })
        }));
        const parsed = JSON.parse(new TextDecoder().decode(response.body));
        const cat = parsed.output.message.content[0].text.trim().toLowerCase();
        return categories.includes(cat) ? cat : 'other';
    } catch {
        return 'other';
    }
};

// Generate AI insight
const generateInsight = async (transactions) => {
    if (transactions.length < 3) return null;
    const summary = transactions.slice(0, 20).map(t =>
        `${t.type}: $${t.amount} on ${t.category} (${t.merchant || t.note || 'unknown'})`
    ).join('\n');
    const prompt = `Based on these recent transactions, give ONE short, specific, actionable insight (max 20 words). Be direct and conversational, not generic:\n${summary}\nInsight:`;
    try {
        const response = await bedrockClient.send(new InvokeModelCommand({
            modelId: "us.amazon.nova-micro-v1:0",
            contentType: "application/json",
            accept: "application/json",
            body: JSON.stringify({
                messages: [{ role: "user", content: [{ text: prompt }] }],
                inferenceConfig: { temperature: 0.7, maxTokens: 50 }
            })
        }));
        const parsed = JSON.parse(new TextDecoder().decode(response.body));
        return parsed.output.message.content[0].text.trim();
    } catch {
        return null;
    }
};

// Predict next month spending per category
const predictSpending = async (transactions) => {
    const categoryTotals = {};
    transactions.forEach(t => {
        if (t.type === 'expense') {
            categoryTotals[t.category] = (categoryTotals[t.category] || 0) + parseFloat(t.amount);
        }
    });
    const avg = {};
    Object.keys(categoryTotals).forEach(cat => {
        avg[cat] = Math.round(categoryTotals[cat] / 3);
    });
    return avg;
};

export const handler = async (event) => {
    try {
        const method = event.httpMethod || event.requestContext?.http?.method || "";
        const path = event.path || event.rawPath || "/";
        const params = event.queryStringParameters || {};

        if (method === "OPTIONS") return ok("OK");

        // ─── GET ROUTES ───
        if (method === "GET") {
            const userId = params.userId;
            if (!userId) return err("userId required", 400);

            // GET transactions
            if (path.includes("/transactions")) {
                const monthYear = params.monthYear;
                let items;
                if (monthYear) {
                    const result = await docClient.send(new QueryCommand({
                        TableName: TX_TABLE,
                        KeyConditionExpression: "userId = :uid",
                        FilterExpression: "begins_with(#ts, :month)",
                        ExpressionAttributeNames: { "#ts": "timestamp" },
                        ExpressionAttributeValues: { ":uid": userId, ":month": monthYear },
                        ScanIndexForward: false
                    }));
                    items = result.Items || [];
                } else {
                    const result = await docClient.send(new QueryCommand({
                        TableName: TX_TABLE,
                        KeyConditionExpression: "userId = :uid",
                        ExpressionAttributeValues: { ":uid": userId },
                        ScanIndexForward: false,
                        Limit: 200
                    }));
                    items = result.Items || [];
                }
                return ok(items);
            }

            // GET budgets
            if (path.includes("/budgets")) {
                const monthYear = params.monthYear || new Date().toISOString().slice(0, 7);
                const result = await docClient.send(new QueryCommand({
                    TableName: BUDGET_TABLE,
                    KeyConditionExpression: "userId = :uid AND monthYear = :my",
                    ExpressionAttributeValues: { ":uid": userId, ":my": monthYear }
                }));
                return ok(result.Items?.[0] || { budgets: {} });
            }

            // GET accounts
            if (path.includes("/accounts")) {
                const result = await docClient.send(new QueryCommand({
                    TableName: ACCOUNTS_TABLE,
                    KeyConditionExpression: "userId = :uid",
                    ExpressionAttributeValues: { ":uid": userId }
                }));
                return ok(result.Items || []);
            }

            // GET categories
            if (path.includes("/categories")) {
                const result = await docClient.send(new QueryCommand({
                    TableName: CATEGORIES_TABLE,
                    KeyConditionExpression: "userId = :uid",
                    ExpressionAttributeValues: { ":uid": userId }
                }));
                return ok(result.Items || []);
            }

            // GET insights
            if (path.includes("/insights")) {
                const txResult = await docClient.send(new QueryCommand({
                    TableName: TX_TABLE,
                    KeyConditionExpression: "userId = :uid",
                    ExpressionAttributeValues: { ":uid": userId },
                    ScanIndexForward: false,
                    Limit: 50
                }));
                const transactions = txResult.Items || [];
                const insight = await generateInsight(transactions);
                const prediction = await predictSpending(transactions);
                return ok({ insight, prediction });
            }
        }

        // ─── POST ROUTES ───
        if (method === "POST") {
            const body = typeof event.body === "string" ? JSON.parse(event.body) : event.body;

            // Scan receipt
            if (path.includes("/scan-upload-url")) {
                const { filename, contentType } = body;
                const key = `receipts/${Date.now()}-${filename}`;
                const cmd = new PutObjectCommand({ Bucket: BUCKET, Key: key, ContentType: contentType });
                const uploadUrl = await getSignedUrl(s3Client, cmd, { expiresIn: 300 });
                return ok({ uploadUrl, fileKey: key });
            }

            if (path.includes("/scan-receipt")) {
                const { fileKey } = body;
                const s3Res = await s3Client.send(new GetObjectCommand({ Bucket: BUCKET, Key: fileKey }));
                const chunks = [];
                for await (const chunk of s3Res.Body) chunks.push(chunk);
                const base64 = Buffer.concat(chunks).toString("base64");
                const ext = fileKey.split('.').pop().toLowerCase();
                const mime = ext === "png" ? "image/png" : "image/jpeg";

                const geminiRes = await fetch(
                    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${process.env.GEMINI_API_KEY}`,
                    {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                            contents: [{
                                parts: [
                                    { inline_data: { mime_type: mime, data: base64 } },
                                    { text: `You are a financial data extractor. Analyze this receipt and extract ALL information. Return ONLY valid JSON, no markdown:
{
  "merchant": "store name",
  "date": "YYYY-MM-DD or null",
  "items": [
    {"name": "item name", "quantity": 1, "price": 0.00, "category": "food/transport/shopping/health/entertainment/bills/other"}
  ],
  "subtotal": 0.00,
  "tax": 0.00,
  "discount": 0.00,
  "total": 0.00,
  "category": "best category for whole bill",
  "currency": "USD"
}
Extract every single line item. For tax, extract exact amount. If a field is not found, use null for strings and 0 for numbers.` }
                                ]
                            }]
                        })
                    }
                );
                const geminiData = await geminiRes.json();
                if (!geminiData.candidates?.[0]) return err("Vision AI failed");
                let text = geminiData.candidates[0].content.parts[0].text.trim();
                text = text.replace(/```json/g, "").replace(/```/g, "").trim();
                return ok(JSON.parse(text));
            }

            // Add transaction
            if (path.includes("/transactions")) {
                const { userId, type, amount, merchant, note, category, account, items, tax, subtotal, total, date, receiptKey } = body;
                
                // Auto-categorize if no category provided
                let finalCategory = category;
                if (!category || category === 'auto') {
                    finalCategory = await categorizeEntry(merchant || note || 'unknown');
                }

                const transactionId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
                const timestamp = date || new Date().toISOString();

                const item = {
                    userId,
                    transactionId,
                    type,
                    amount: parseFloat(amount),
                    merchant: merchant || null,
                    note: note || null,
                    category: finalCategory,
                    account: account || 'cash',
                    items: items || null,
                    tax: tax || 0,
                    subtotal: subtotal || parseFloat(amount),
                    total: total || parseFloat(amount),
                    receiptKey: receiptKey || null,
                    timestamp,
                    createdAt: new Date().toISOString()
                };

                await docClient.send(new PutCommand({ TableName: TX_TABLE, Item: item }));
                return ok(item);
            }

            // Save budget
            if (path.includes("/budgets")) {
                const { userId, monthYear, budgets } = body;
                await docClient.send(new PutCommand({
                    TableName: BUDGET_TABLE,
                    Item: { userId, monthYear, budgets, updatedAt: new Date().toISOString() }
                }));
                return ok({ success: true });
            }

            // Add account
            if (path.includes("/accounts")) {
                const { userId, name, type, balance, color } = body;
                const accountId = `${Date.now()}`;
                await docClient.send(new PutCommand({
                    TableName: ACCOUNTS_TABLE,
                    Item: { userId, accountId, name, type, balance: parseFloat(balance) || 0, color, createdAt: new Date().toISOString() }
                }));
                return ok({ accountId });
            }

            // Add category
            if (path.includes("/categories")) {
                const { userId, name, icon, color } = body;
                const categoryId = `${Date.now()}`;
                await docClient.send(new PutCommand({
                    TableName: CATEGORIES_TABLE,
                    Item: { userId, categoryId, name, icon, color, createdAt: new Date().toISOString() }
                }));
                return ok({ categoryId });
            }

            // Categorize single entry
            if (path.includes("/categorize")) {
                const { description } = body;
                const category = await categorizeEntry(description);
                return ok({ category });
            }
        }

        // ─── DELETE ROUTES ───
        if (method === "DELETE") {
            const body = typeof event.body === "string" ? JSON.parse(event.body) : event.body;

            if (path.includes("/transactions")) {
                await docClient.send(new DeleteCommand({
                    TableName: TX_TABLE,
                    Key: { userId: body.userId, transactionId: body.transactionId }
                }));
                return ok({ success: true });
            }

            if (path.includes("/accounts")) {
                await docClient.send(new DeleteCommand({
                    TableName: ACCOUNTS_TABLE,
                    Key: { userId: body.userId, accountId: body.accountId }
                }));
                return ok({ success: true });
            }
        }

        return err("Invalid route", 400);

    } catch (e) {
        console.error("Lambda error:", e);
        return err(e.message);
    }
};