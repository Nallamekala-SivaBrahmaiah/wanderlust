resource "aws_ecr_repository" "frontend" {
  name                 = "wanderlust-frontend"
  image_tag_mutability = "MUTABLE"
  force_delete         = true
}

resource "aws_ecr_repository" "backend" {
  name                 = "wanderlust-backend"
  image_tag_mutability = "MUTABLE"
  force_delete         = true
}
