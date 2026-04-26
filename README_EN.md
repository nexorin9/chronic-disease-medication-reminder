# Chronic Disease Cross-Hospital Duplicate Medication Reminder Card Generator

## Project Overview

Automatically detects duplicate medication risks when chronic disease patients fill prescriptions across different hospitals, generates "Medication Overlap Reminder Cards" that can be printed for patients or pushed to internet hospital mini-programs. Addresses the safety hazard of patients unknowingly taking duplicate medications and assists the medical insurance office in patient communication.

**Core Values**:
- Reduce duplicate medication risks caused by cross-hospital visits
- Assist medical insurance offices and pharmacies in patient medication safety communication
- Provide printable reminder cards for patients to carry and reference
- Support API integration with internet hospitals and HIS systems

## Features

### Duplicate Medication Detection
- **ATC Classification Detection**: Based on WHO ATC drug classification codes, detects drugs in the same category prescribed to the same patient at different hospitals
- **Multi-level ATC Matching**: Supports ATC levels 1-5 matching, defaults to ATC level 4 (same pharmacological action)
- **Time Window Analysis**: Supports customizable time windows (default 30 days) to detect duplicate medication risks within the window

### Risk Assessment
- **Three-tier Risk Levels**: High risk (same category duplication/contraindicated combination), Medium risk (same ATC level 4 duplication), Low risk (same ATC level 3 duplication)
- **Intelligent Suggestion Generation**: Automatically generates patient-readable suggestion text based on risk level
- **Cross-Hospital Identification**: Automatically identifies cross-hospital prescription situations and highlights them in the reminder card

### Multi-format Output
- **PDF Reminder Card**: Formatted printable reminder card containing patient information, duplicate medication details, suggestions, and disclaimer
- **TXT Text Format**: Suitable for terminal viewing and copy-paste
- **JSON Format**: Facilitates system integration and secondary development

### CLI Command-line Tool
- `detect`: Detect duplicate medications, supports batch processing
- `generate`: Generate reminder card for a specific patient
- `batch`: Batch generate reminder cards for all patients
- `search`: Search drug ATC classification information
- `stats`: Summarize prescription data overview

### Web API Service
- RESTful API interface for system integration
- Health check endpoint supporting Kubernetes/Docker health probes
- Cross-origin request support (CORS)
- Request logging

## Tech Stack

- **Runtime**: Node.js 18+
- **Language**: TypeScript 6.0
- **PDF Generation**: pdfkit
- **Web Framework**: Express 5.x
- **CLI Framework**: commander
- **Testing Framework**: Jest

## Installation

### Requirements

- Node.js >= 18.0.0
- npm >= 9.0.0
- Docker (optional, for containerized deployment)

### Installation Steps

```bash
# Enter project directory
cd chronic-disease-medication-reminder

# Install dependencies
npm install

# Build project
npm run build
```

### Docker Deployment (Recommended)

```bash
# Quick deployment with Docker Compose
docker-compose up -d

# View service status
docker-compose ps

# View logs
docker-compose logs -f

# Stop service
docker-compose down
```

For detailed Docker deployment instructions, see [docs/docker.md](docs/docker.md).

### Verify Installation

```bash
# View CLI help
node dist/cli/index.js --help

# Run tests
npm test
```

## Usage

### CLI Tool

#### Detect Duplicate Medications

```bash
# Basic usage: detect and output text format results
node dist/cli/index.js detect -i data/sample-prescriptions.json -o ./output

# Specify PDF output format
node dist/cli/index.js detect -i data/sample-prescriptions.json -o ./output -f pdf

# Specify 60-day time window
node dist/cli/index.js detect -i data/sample-prescriptions.json -t 60

# Specify ATC matching level 3 (more lenient matching)
node dist/cli/index.js detect -i data/sample-prescriptions.json -a 3

# Show verbose output
node dist/cli/index.js detect -i data/sample-prescriptions.json --verbose
```

#### Generate Reminder Card

```bash
# Generate PDF reminder card for a specific patient
node dist/cli/index.js generate -i data/sample-prescriptions.json -p P001 -o ./output/reminder-P001.pdf

# Generate TXT format reminder card
node dist/cli/index.js generate -i data/sample-prescriptions.json -p P001 -f txt

# Use custom template
node dist/cli/index.js generate -i data/sample-prescriptions.json -p P001 --template templates/custom-template.txt
```

#### Batch Generate Reminder Cards

```bash
# Batch generate TXT reminder cards for all patients
node dist/cli/index.js batch -i data/sample-prescriptions.json -o ./output -f txt

# Batch generate PDF reminder cards
node dist/cli/index.js batch -i data/sample-prescriptions.json -o ./output -f pdf
```

#### Search Drug ATC Classification

```bash
# Search by drug name
node dist/cli/index.js search -k amlodipine

# Search by keyword, limit result count
node dist/cli/index.js search -k "calcium channel" -l 20
```

#### View Prescription Statistics

```bash
# Display prescription data statistics
node dist/cli/index.js stats -i data/sample-prescriptions.json
```

### Web API

#### Start API Service

```bash
# Start service (default port 3000)
npm run api

# Start in development mode (with hot reload)
npm run api:dev
```

#### API Endpoint Examples

```bash
# Health check
curl http://localhost:3000/health

# Detect duplicate medications
curl -X POST http://localhost:3000/api/detect \
  -H "Content-Type: application/json" \
  -d @data/sample-prescriptions.json

# Batch detection (with statistics)
curl -X POST http://localhost:3000/api/detect/batch \
  -H "Content-Type: application/json" \
  -d @data/sample-prescriptions.json

# Generate reminder card
curl -X POST http://localhost:3000/api/reminder/generate \
  -H "Content-Type: application/json" \
  -d @data/sample-prescriptions.json

# Search drugs
curl "http://localhost:3000/api/drugs/search?name=amlodipine"

# Get drug list
curl "http://localhost:3000/api/drugs?page=1&limit=20"
```

For detailed API documentation, see [docs/api.md](docs/api.md).

## Project Structure

```
chronic-disease-medication-reminder/
├── src/
│   ├── types/          # Type definitions
│   │   └── index.ts    # Core data types
│   ├── loaders/        # Data loaders
│   │   ├── atcLoader.ts          # ATC classification data loading
│   │   └── prescriptionLoader.ts # Prescription data loading
│   ├── detector/       # Detection engine
│   │   ├── duplicateDetector.ts  # Duplicate medication detection
│   │   ├── riskAssessor.ts       # Risk assessment
│   │   └── suggestionGenerator.ts # Suggestion generation
│   ├── generator/      # Reminder card generator
│   │   ├── reminderCardGenerator.ts # Reminder card content generation
│   │   └── templateEngine.ts        # Template engine
│   ├── export/         # Output modules
│   │   ├── pdfExporter.ts   # PDF export
│   │   └── printExporter.ts # Text export
│   ├── push/           # Push service
│   │   └── pushService.ts    # Mini-program push (Mock)
│   ├── cli/            # CLI tool
│   │   ├── index.ts    # CLI entry point
│   │   └── formatter.ts # Output formatting
│   ├── api/            # Web API
│   │   ├── server.ts   # Server configuration
│   │   └── routes/     # Route modules
│   └── utils/          # Utility functions
├── data/               # Sample data
│   ├── sample-prescriptions.json # Sample prescription data
│   └── drug-atc-codes.json       # Drug ATC classification
├── templates/          # Template files
│   └── reminder-card-template.txt
├── tests/              # Test files
│   ├── detector/       # Detection engine tests
│   ├── generator/      # Generator tests
│   ├── loaders/        # Loader tests
│   └── integration/    # Integration tests
└── docs/               # Documentation
    └── api.md          # API documentation
```

## Configuration

### Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `TIME_WINDOW_DAYS` | Detection time window (days) | 30 |
| `ATC_MATCH_LEVEL` | ATC matching level (1-5) | 4 |
| `RISK_THRESHOLD_HIGH` | High risk threshold | 3 |
| `RISK_THRESHOLD_MEDIUM` | Medium risk threshold | 2 |
| `OUTPUT_FORMAT` | Default output format | txt |
| `API_PORT` | API service port | 3000 |
| `API_HOST` | API service host | 0.0.0.0 |

### Configuration File

Supports configuration via `config/default.json` file (see Task 30 for details).

## Data Format

### Prescription Data Format (JSON)

```json
[
  {
    "patientId": "P001",
    "patientName": "Zhang San",
    "drugName": "Amlodipine Tablets",
    "atcCode": "C08CA01",
    "hospitalName": "City People's Hospital",
    "prescriptionDate": "2024-01-15",
    "quantity": 30,
    "dosage": "5mg qd",
    "department": "Cardiology",
    "doctorName": "Dr. Li"
  }
]
```

### Prescription Data Format (CSV)

```csv
PatientID,PatientName,DrugName,ATCCode,HospitalName,PrescriptionDate,Quantity
P001,Zhang San,Amlodipine Tablets,C08CA01,City People's Hospital,2024-01-15,30
```

## Use Cases

- **Medical Insurance Office**: Patient medication consultation, cross-hospital medication reminders
- **Internet Hospital**: Medication reminder push, patient education
- **Hospital Pharmacy**: Dispensing review, medication safety alerts
- **Chronic Disease Management**: Follow-up medication review, medication guidance
- **Regional Health Platform**: Cross-hospital medication data integration and analysis

## FAQ

### Q: How to add new drug ATC classifications?

A: Edit the `data/drug-atc-codes.json` file and add new drug records following the existing format. ATC codes can be referenced from the [WHO ATC Classification System](https://www.whocc.no/atc_ddd_index/).

### Q: How to customize the reminder card template?

A: Edit the `templates/reminder-card-template.txt` file, using `{{variableName}}` syntax to insert dynamic content. Supported variables include: `patientName`, `reminderDate`, `duplicateItems`, `suggestion`, `disclaimer`, etc.

### Q: How to adjust risk level criteria?

A: Adjust via the `config` parameter in API requests or CLI parameters like `--time-window` and `--atc-level`. High risk threshold can be configured via `highRiskThreshold`.

### Q: What if Chinese characters display as boxes in PDF output?

A: You need to configure a Chinese font. Specify the `fontPath` parameter in PDF export configuration, pointing to a Chinese-supporting font file (e.g., Source Han Sans).

### Q: How to integrate with existing systems?

A: Two integration methods are provided:
1. **CLI Integration**: Call via command line and parse output results
2. **API Integration**: Start API service and call via HTTP requests

### Q: Are the detection results accurate?

A: This tool performs detection based on ATC classification, which has certain limitations:
- Drugs with the same ATC code may have different formulations or specifications
- Some drugs may have legitimate combination therapy scenarios
- Detection results are for reference only and should be combined with clinical judgment

## Important Notes

1. **For Reference Only**: Detection results are for reference only and do not replace professional medical judgment
2. **Data Security**: Prescription data contains sensitive information; please ensure data protection and privacy compliance
3. **Testing Verification**: Recommend thorough testing before formal use
4. **Disclaimer**: Reminder cards include a disclaimer; please confirm it meets institutional requirements before use

## Development

### Running Tests

```bash
# Run all tests
npm test

# Run specific test file
npm test -- --testPathPatterns="duplicateDetector"

# Generate test coverage report
npm run test:coverage
```

### Code Linting

```bash
# Run lint check
npm run lint
```

## License

MIT License

---

## Support the Author

If you find this project helpful, feel free to buy me a coffee! ☕

![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| Chain | Address |
|-------|---------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
