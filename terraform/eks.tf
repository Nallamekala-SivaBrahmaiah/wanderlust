resource "aws_iam_role" "eks_cluster" {
  name = "${var.project_name}-eks-cluster-role"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "eks.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
}

resource "aws_iam_role_policy_attachment" "eks_cluster_policy" {
  role       = aws_iam_role.eks_cluster.name
  policy_arn = "arn:aws:iam::aws:policy/AmazonEKSClusterPolicy"
}

resource "aws_eks_cluster" "main" {
  name     = var.cluster_name
  role_arn = aws_iam_role.eks_cluster.arn

  vpc_config {
    subnet_ids         = aws_subnet.public[*].id
    security_group_ids = [aws_security_group.eks_nodes.id]
  }

  depends_on = [aws_iam_role_policy_attachment.eks_cluster_policy]
}

resource "aws_iam_role" "eks_nodes" {
  name = "${var.project_name}-eks-node-role"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "ec2.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
}

resource "aws_iam_role_policy_attachment" "node_policies" {
  for_each = toset([
    "arn:aws:iam::aws:policy/AmazonEKSWorkerNodePolicy",
    "arn:aws:iam::aws:policy/AmazonEKS_CNI_Policy",
    "arn:aws:iam::aws:policy/AmazonEC2ContainerRegistryReadOnly",
  ])
  role       = aws_iam_role.eks_nodes.name
  policy_arn = each.value
}

resource "aws_key_pair" "giffy" {
  key_name   = "giffy"
  public_key = "ssh-rsa AAAAB3NzaC1yc2EAAAADAQABAAABAQC6C8Xi43gFiAvXaOjA9h2J7mdsn0MFjT9pjhQwanV/FtXyN+XPhOTlWu72rFMi/QySynOvL2L/2YSruEaqC2PuvVJOixXq6z2KIUbroz5VHNB8pXBQ786uiwXzQS2p8nSrcCKuuRe7OWPlwCRZequIMhAc6WVxjsJoFyFsWpqKSgnEygP0ZdvxXQDI+O3HqyDheG/n/znf5RlB0AYfv5Fhcfdv9C5kyfuwA1F+iiXh0zsNKyzjFtnnhZknT0JUFG9jUrMLTrfzmxLrNYTBLCmU9wnhOf2jjChfsgLngRmMMAvS1EBrWRd3e0lCVUB4pr8pvvjECCEO/IEEbb+kZWeX"
}

resource "aws_eks_node_group" "workers" {
  cluster_name    = aws_eks_cluster.main.name
  node_group_name = "${var.project_name}-ec2-workers"
  node_role_arn   = aws_iam_role.eks_nodes.arn
  subnet_ids      = aws_subnet.public[*].id
  instance_types  = ["t3.medium"]
  disk_size       = 40

  remote_access {
    ec2_ssh_key               = aws_key_pair.giffy.key_name
    source_security_group_ids = [aws_security_group.eks_nodes.id]
  }

  scaling_config {
    desired_size = 2
    max_size     = 3
    min_size     = 1
  }

  depends_on = [aws_iam_role_policy_attachment.node_policies]
}
