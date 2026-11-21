variable "bucket_name" {
  description = "Globally unique S3 bucket name for durable Kotonoha TTS audio (e.g. kotonoha-tts-prod-12345)."
  type        = string
}

variable "aws_region" {
  description = "AWS region for the S3 bucket."
  type        = string
  default     = "us-east-1"
}

variable "tts_prefix" {
  description = "Key prefix inside the bucket for TTS objects (must match S3_TTS_PREFIX)."
  type        = string
  default     = "tts/v1"
}

variable "iam_user_name" {
  description = "Least-privilege IAM user name for the Kotonoha app."
  type        = string
  default     = "kotonoha-tts-app"
}

variable "create_iam_access_key" {
  description = "Create an IAM access key for the app user. Set false if running with an AWS IAM Role / OIDC."
  type        = bool
  default     = true
}

variable "expiration_days" {
  description = "Auto-expire cached TTS audio after this many days (0 disables expiration)."
  type        = number
  default     = 365
}

variable "tags" {
  description = "Tags applied to all created AWS resources."
  type        = map(string)
  default = {
    Project   = "kotonoha"
    Component = "tts-audio"
    ManagedBy = "terraform"
  }
}
