output "s3_bucket" {
  description = "Created S3 bucket name."
  value       = aws_s3_bucket.tts.bucket
}

output "s3_region" {
  description = "AWS region of the S3 bucket."
  value       = var.aws_region
}

output "s3_tts_prefix" {
  description = "Key prefix for TTS audio objects."
  value       = local.clean_prefix
}

output "s3_access_key_id" {
  description = "Access key ID for the least-privilege TTS IAM user."
  value       = var.create_iam_access_key ? aws_iam_access_key.tts_app[0].id : null
  sensitive   = true
}

output "s3_secret_access_key" {
  description = "Secret access key for the least-privilege TTS IAM user."
  value       = var.create_iam_access_key ? aws_iam_access_key.tts_app[0].secret : null
  sensitive   = true
}

output "env_snippet" {
  description = "Ready-to-paste .env.local snippet."
  sensitive   = true
  value = join("\n", compact([
    "S3_BUCKET=\"${aws_s3_bucket.tts.bucket}\"",
    "S3_REGION=\"${var.aws_region}\"",
    var.create_iam_access_key ? "S3_ACCESS_KEY_ID=\"${aws_iam_access_key.tts_app[0].id}\"" : "",
    var.create_iam_access_key ? "S3_SECRET_ACCESS_KEY=\"${aws_iam_access_key.tts_app[0].secret}\"" : "",
    "S3_TTS_PREFIX=\"${local.clean_prefix}\"",
  ]))
}
