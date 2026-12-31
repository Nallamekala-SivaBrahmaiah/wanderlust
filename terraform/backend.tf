terraform {
  backend "s3" {
    bucket = "wanderlust-tfstate-656794595479"
    key    = "wanderlust/terraform.tfstate"
    region = "ap-south-1"
  }
}
