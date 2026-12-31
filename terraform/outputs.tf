output "eks_cluster_name" {
  value = aws_eks_cluster.main.name
}

output "giffy_server_public_ip" {
  value = aws_instance.giffy_server.public_ip
}

output "jenkins_url" {
  value = "http://${aws_instance.giffy_server.public_ip}:8080"
}

output "frontend_ecr_url" {
  value = aws_ecr_repository.frontend.repository_url
}

output "backend_ecr_url" {
  value = aws_ecr_repository.backend.repository_url
}
