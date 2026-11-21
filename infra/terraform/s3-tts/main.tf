provider "aws" {
  region = var.aws_region
}

locals {
  clean_prefix = trim(var.tts_prefix, "/")
}

resource "aws_s3_bucket" "tts" {
  bucket = var.bucket_name
  tags   = var.tags
}

# Block all public access (ACL & policy)
resource "aws_s3_bucket_public_access_block" "tts" {
  bucket                  = aws_s3_bucket.tts.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

# Disable legacy ACLs completely
resource "aws_s3_bucket_ownership_controls" "tts" {
  bucket = aws_s3_bucket.tts.id

  rule {
    object_ownership = "BucketOwnerEnforced"
  }
}

# Encrypt all objects at rest using SSE-S3 (AES256)
resource "aws_s3_bucket_server_side_encryption_configuration" "tts" {
  bucket = aws_s3_bucket.tts.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
    bucket_key_enabled = true
  }
}

# Enforce HTTPS-only (TLS) transport for all S3 operations
data "aws_iam_policy_document" "tts_tls_only" {
  statement {
    sid     = "DenyInsecureTransport"
    effect  = "Deny"
    actions = ["s3:*"]

    principals {
      type        = "*"
      identifiers = ["*"]
    }

    resources = [
      aws_s3_bucket.tts.arn,
      "${aws_s3_bucket.tts.arn}/*",
    ]

    condition {
      test     = "Bool"
      variable = "aws:SecureTransport"
      values   = ["false"]
    }
  }
}

resource "aws_s3_bucket_policy" "tts_tls_only" {
  bucket     = aws_s3_bucket.tts.id
  policy     = data.aws_iam_policy_document.tts_tls_only.json
  depends_on = [aws_s3_bucket_public_access_block.tts]
}

# Bound long-term storage and clean up failed multipart uploads
resource "aws_s3_bucket_lifecycle_configuration" "tts" {
  bucket = aws_s3_bucket.tts.id

  rule {
    id     = "abort-incomplete-multipart"
    status = "Enabled"

    filter {}

    abort_incomplete_multipart_upload {
      days_after_initiation = 7
    }
  }

  dynamic "rule" {
    for_each = var.expiration_days > 0 ? [1] : []
    content {
      id     = "expire-old-tts-audio"
      status = "Enabled"

      filter {
        prefix = "${local.clean_prefix}/"
      }

      expiration {
        days = var.expiration_days
      }
    }
  }
}

# Least-privilege IAM user scoped ONLY to GetObject + PutObject under <tts_prefix>/*
resource "aws_iam_user" "tts_app" {
  name = var.iam_user_name
  tags = var.tags
}

data "aws_iam_policy_document" "tts_app" {
  statement {
    sid    = "KotonohaTtsReadWrite"
    effect = "Allow"
    actions = [
      "s3:GetObject",
      "s3:PutObject",
    ]
    resources = [
      "${aws_s3_bucket.tts.arn}/${local.clean_prefix}/*",
    ]
  }
}

resource "aws_iam_user_policy" "tts_app" {
  name   = "${var.iam_user_name}-s3-tts"
  user   = aws_iam_user.tts_app.name
  policy = data.aws_iam_policy_document.tts_app.json
}

resource "aws_iam_access_key" "tts_app" {
  count = var.create_iam_access_key ? 1 : 0
  user  = aws_iam_user.tts_app.name
}
