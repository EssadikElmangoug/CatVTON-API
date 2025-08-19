# CatVTON Virtual Try-On API

A REST API for virtual try-on using the CatVTON model with authentication and API key management.

## Setup

1. Install dependencies:
```bash
npm install
```

2. Start the server:
```bash
npm run dev
```

The server will run on `http://localhost:3000`

3. Access the admin dashboard:
   - URL: `http://localhost:3000`
   - Default credentials:
     - Username: `admin`
     - Password: `admin123`
   - ⚠️ **Important**: Change the default password after first login!

## Authentication

The API requires authentication using API keys. To get an API key:

1. Login to the admin dashboard at `http://localhost:3000`
2. Create a new API key with a descriptive name
3. Use the generated API key in your requests

## API Endpoints

### POST /tryon

Virtual try-on endpoint that takes two images and optional parameters.

**Required Parameters:**
- `personImage` (file): The person's image
- `clothImage` (file): The clothing item image

**Optional Parameters:**
- `cloth_type` (string): Type of clothing - "upper", "lower", or "overall" (default: "upper")
- `num_inference_steps` (number): Number of inference steps (default: 40)
- `guidance_scale` (number): CFG strength (default: 2.5)
- `seed` (number): Random seed (default: 5)
- `show_type` (string): Display type - "result only", "input & result", or "input & mask & result" (default: "result only")

**Example Request:**
```bash
curl -X POST http://localhost:3000/tryon \
  -H "X-API-Key: YOUR_API_KEY" \
  -F "personImage=@person.jpg" \
  -F "clothImage=@cloth.jpg" \
  -F "cloth_type=upper" \
  -F "num_inference_steps=40" \
  -F "guidance_scale=2.5" \
  -F "seed=5" \
  -F "show_type=result only"
```

**Alternative with query parameter:**
```bash
curl -X POST "http://localhost:3000/tryon?api_key=YOUR_API_KEY" \
  -F "personImage=@person.jpg" \
  -F "clothImage=@cloth.jpg"
```

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "path": "/tmp/gradio/...",
      "url": "https://...",
      "size": null,
      "orig_name": "image.webp",
      "mime_type": null,
      "is_stream": false,
      "meta": { "_type": "gradio.FileData" }
    }
  ]
}
```

### GET /health

Health check endpoint.

**Response:**
```json
{
  "status": "OK",
  "message": "Try-on API is running"
}
```

## JavaScript Example

```javascript
const formData = new FormData();
formData.append('personImage', personImageFile);
formData.append('clothImage', clothImageFile);
formData.append('cloth_type', 'upper');
formData.append('num_inference_steps', '40');

const response = await fetch('http://localhost:3000/tryon', {
  method: 'POST',
  headers: {
    'X-API-Key': 'YOUR_API_KEY'
  },
  body: formData
});

const result = await response.json();
console.log(result.data[0].url); // URL to the generated image
```

## Python Example

```python
import requests

files = {
    'personImage': open('person.jpg', 'rb'),
    'clothImage': open('cloth.jpg', 'rb')
}
headers = {
    'X-API-Key': 'YOUR_API_KEY'
}
data = {'cloth_type': 'upper'}

response = requests.post('http://localhost:3000/tryon', 
                        files=files, 
                        data=data, 
                        headers=headers)
result = response.json()
print(result['data'][0]['url'])
```

## Error Handling

The API returns appropriate HTTP status codes:
- `400`: Missing required parameters
- `401`: Missing or invalid API key
- `403`: Admin access required
- `500`: Internal server error

Error responses include an `error` field with a description of the issue.

## Admin Dashboard

The admin dashboard provides:
- **API Key Management**: Create and delete API keys
- **User Authentication**: Secure login system
- **Database**: SQLite database for storing users and API keys

### Default Admin Account
- **Username**: `admin`
- **Password**: `admin123`
- **⚠️ Security**: Change the default password immediately after first login!

### Database
The system uses SQLite with two tables:
- `users`: Stores admin user accounts
- `api_keys`: Stores generated API keys with metadata
