# Terraform: Private S3 Bucket for Kotonoha TTS Audio

Provisions a hardened, private AWS S3 bucket and a least-privilege IAM user scoped exclusively to `s3:GetObject` and `s3:PutObject` under `tts/v1/*`.

## What it creates
- Private S3 bucket with **Block Public Access** (all 4 settings enabled) and **BucketOwnerEnforced** (ACLs disabled)
- Default **SSE-S3 (`AES256`)** server-side encryption with Bucket Keys
- **HTTPS-only** bucket policy (`Deny` when `aws:SecureTransport = false`)
- Lifecycle rule to abort incomplete multipart uploads (7 days) and expire unused objects after `expiration_days` (default: 365 days; set `0` to keep forever)
- Dedicated IAM user with `s3:GetObject` + `s3:PutObject` on `<bucket>/tts/v1/*` only (no `ListBucket`, no `DeleteObject`)

## Quickstart

```bash
cd infra/terraform/s3-tts

# 1. Configure your globally unique bucket name
cp terraform.tfvars.example terraform.tfvars
# Edit terraform.tfvars and set bucket_name

# 2. Authenticate with AWS (e.g. `aws configure` or `aws sso login`)
terraform init
terraform plan
terraform apply

# 3. Print the ready-to-paste .env.local variables
terraform output -raw env_snippet
```

Paste the output into your project root `.env.local` and restart the app.

> **Security note:** When `create_iam_access_key = true`, `terraform.tfstate` stores the generated IAM secret key. Keep `terraform.tfstate` local (it is gitignored) or configure an encrypted remote backend (e.g. S3 + KMS). If deploying on AWS ECS/EC2/Lambda, set `create_iam_access_key = false` and attach the same policy to your runtime IAM role instead.
