# SDK Generator for Nexus API Gateway

Automatically generate client SDKs from OpenAPI specification.

## Supported Languages

- **TypeScript** (axios-based)
- **JavaScript** (ES6+)
- **Python** (requests-based)
- **Go**
- **PHP** (Guzzle-based)
- **Java** (OkHttp3-based)
- **C#** (.NET)
- **Ruby**

## Quick Start

### 1. Install Dependencies

```bash
npm install
```

### 2. Generate SDKs

```bash
# Generate all SDKs
npm run generate:all

# Or generate specific language
npm run generate:typescript
npm run generate:javascript
npm run generate:python
npm run generate:go
```

### 3. Find Generated SDKs

Output directory structure:
```
output/
├── typescript/    # TypeScript SDK
├── javascript/    # JavaScript SDK
├── python/        # Python SDK
├── go/            # Go SDK
├── php/           # PHP SDK
├── java/          # Java SDK
├── csharp/        # C# SDK
└── ruby/          # Ruby SDK
```

## Usage Examples

### TypeScript/JavaScript

```typescript
import { Configuration, DefaultApi } from '@nexusgames/api-client';

const config = new Configuration({
  basePath: 'https://api.nexusgames.com',
  accessToken: 'YOUR_JWT_TOKEN',
});

const api = new DefaultApi(config);

// Get API version
const version = await api.apiVersionGet();
console.log(version.data);

// Health check
const health = await api.healthGet();
console.log(health.data);
```

### Python

```python
from nexus_api_client import Configuration, DefaultApi
from nexus_api_client.rest import ApiException

config = Configuration()
config.host = "https://api.nexusgames.com"
config.access_token = "YOUR_JWT_TOKEN"

api = DefaultApi(nexus_api_client.ApiClient(config))

try:
    # Get API version
    version = api.api_version_get()
    print(version)
except ApiException as e:
    print(f"Exception: {e}")
```

### Go

```go
package main

import (
    "context"
    "fmt"
    nexusapi "github.com/nexusgames/api-client-go"
)

func main() {
    config := nexusapi.NewConfiguration()
    config.Host = "api.nexusgames.com"
    config.Scheme = "https"

    client := nexusapi.NewAPIClient(config)
    auth := context.WithValue(context.Background(), nexusapi.ContextAccessToken, "YOUR_JWT_TOKEN")

    // Get API version
    version, resp, err := client.DefaultApi.ApiVersionGet(auth).Execute()
    if err != nil {
        fmt.Println(err)
        return
    }
    fmt.Printf("Version: %+v\n", version)
}
```

### PHP

```php
<?php
require_once(__DIR__ . '/vendor/autoload.php');

$config = NexusGames\ApiClient\Configuration::getDefaultConfiguration()
    ->setHost('https://api.nexusgames.com')
    ->setAccessToken('YOUR_JWT_TOKEN');

$apiInstance = new NexusGames\ApiClient\Api\DefaultApi(
    new GuzzleHttp\Client(),
    $config
);

try {
    $result = $apiInstance->apiVersionGet();
    print_r($result);
} catch (Exception $e) {
    echo 'Exception: ', $e->getMessage(), PHP_EOL;
}
?>
```

### Java

```java
import com.nexusgames.api.ApiClient;
import com.nexusgames.api.Configuration;
import com.nexusgames.api.api.DefaultApi;
import com.nexusgames.api.model.VersionResponse;

public class Example {
    public static void main(String[] args) {
        ApiClient defaultClient = Configuration.getDefaultApiClient();
        defaultClient.setBasePath("https://api.nexusgames.com");
        defaultClient.setAccessToken("YOUR_JWT_TOKEN");

        DefaultApi apiInstance = new DefaultApi(defaultClient);

        try {
            VersionResponse result = apiInstance.apiVersionGet();
            System.out.println(result);
        } catch (ApiException e) {
            System.err.println("Exception: " + e.getMessage());
        }
    }
}
```

### C#

```csharp
using NexusGames.ApiClient.Api;
using NexusGames.ApiClient.Client;
using NexusGames.ApiClient.Model;

class Program
{
    static void Main(string[] args)
    {
        Configuration config = new Configuration();
        config.BasePath = "https://api.nexusgames.com";
        config.AccessToken = "YOUR_JWT_TOKEN";

        var apiInstance = new DefaultApi(config);

        try
        {
            VersionResponse result = apiInstance.ApiVersionGet();
            Console.WriteLine(result);
        }
        catch (ApiException e)
        {
            Console.WriteLine("Exception: " + e.Message);
        }
    }
}
```

### Ruby

```ruby
require 'nexus_api_client'

NexusApiClient.configure do |config|
  config.host = 'api.nexusgames.com'
  config.scheme = 'https'
  config.access_token = 'YOUR_JWT_TOKEN'
end

api_instance = NexusApiClient::DefaultApi.new

begin
  result = api_instance.api_version_get
  p result
rescue NexusApiClient::ApiError => e
  puts "Exception: #{e}"
end
```

## Customization

### TypeScript Options

Edit `package.json` to customize TypeScript generation:

```json
{
  "scripts": {
    "generate:typescript": "openapi-generator-cli generate -i ../docs/openapi.yml -g typescript-axios -o ./output/typescript --additional-properties=npmName=@nexusgames/api-client,npmVersion=1.0.0,supportsES6=true,withSeparateModelsAndApi=true,modelPackage=models,apiPackage=api"
  }
}
```

**Available Options:**
- `npmName` - Package name
- `npmVersion` - Package version
- `supportsES6` - Use ES6 features
- `withSeparateModelsAndApi` - Separate models and API
- `modelPackage` - Models package name
- `apiPackage` - API package name

### Python Options

```json
{
  "scripts": {
    "generate:python": "openapi-generator-cli generate -i ../docs/openapi.yml -g python -o ./output/python --additional-properties=packageName=nexus_api_client,packageVersion=1.0.0,projectName=nexus-api-client"
  }
}
```

**Available Options:**
- `packageName` - Python package name
- `packageVersion` - Package version
- `projectName` - Project name in setup.py

## Advanced Features

### Custom Templates

1. Create custom templates directory:
```bash
mkdir -p templates/typescript-axios
```

2. Copy default templates:
```bash
openapi-generator-cli author template -g typescript-axios -o templates/typescript-axios
```

3. Modify templates as needed

4. Use custom templates:
```bash
openapi-generator-cli generate \
  -i ../docs/openapi.yml \
  -g typescript-axios \
  -o ./output/typescript \
  -t ./templates/typescript-axios
```

### Global Properties

Create `config.yaml`:

```yaml
globalProperty:
  models:
  apis:
  supportingFiles:
additionalProperties:
  npmName: "@nexusgames/api-client"
  npmVersion: "1.0.0"
```

Use with:
```bash
openapi-generator-cli generate -i ../docs/openapi.yml -g typescript-axios -c config.yaml
```

## Publishing SDKs

### TypeScript (npm)

```bash
cd output/typescript
npm publish --access public
```

### Python (PyPI)

```bash
cd output/python
python setup.py sdist bdist_wheel
twine upload dist/*
```

### Go (GitHub)

```bash
cd output/go
git init
git add .
git commit -m "Initial SDK commit"
git remote add origin https://github.com/nexusgames/api-client-go.git
git push -u origin main
git tag v1.0.0
git push origin v1.0.0
```

### PHP (Packagist)

1. Publish to GitHub
2. Submit to https://packagist.org
3. Install via composer:
```bash
composer require nexusgames/api-client
```

## CI/CD Integration

### GitHub Actions

Create `.github/workflows/generate-sdks.yml`:

```yaml
name: Generate SDKs

on:
  push:
    paths:
      - 'docs/openapi.yml'

jobs:
  generate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3

      - name: Setup Node.js
        uses: actions/setup-node@v3
        with:
          node-version: '18'

      - name: Install dependencies
        run: |
          cd sdk-generator
          npm install

      - name: Generate SDKs
        run: |
          cd sdk-generator
          npm run generate:all

      - name: Upload TypeScript SDK
        uses: actions/upload-artifact@v3
        with:
          name: typescript-sdk
          path: sdk-generator/output/typescript

      - name: Upload Python SDK
        uses: actions/upload-artifact@v3
        with:
          name: python-sdk
          path: sdk-generator/output/python
```

## Validation

Validate OpenAPI spec before generating:

```bash
npm run validate
```

## Troubleshooting

### Issue: Generation fails

**Solution:** Validate OpenAPI spec:
```bash
npm run validate
```

### Issue: Missing models

**Solution:** Check OpenAPI components section has models defined

### Issue: Authentication not working

**Solution:** Ensure securitySchemes are defined in OpenAPI spec

## Best Practices

1. **Version SDKs** - Use semantic versioning
2. **Test SDKs** - Write integration tests
3. **Document** - Include usage examples
4. **Automate** - Use CI/CD for generation
5. **Validate** - Always validate OpenAPI spec first

## Resources

- [OpenAPI Generator](https://openapi-generator.tech/)
- [OpenAPI Specification](https://swagger.io/specification/)
- [Generator Templates](https://openapi-generator.tech/docs/templating)
- [Configuration Options](https://openapi-generator.tech/docs/configuration)

## Support

For issues or questions:
- Check OpenAPI Generator docs
- Validate your OpenAPI spec
- Review generated code for errors
