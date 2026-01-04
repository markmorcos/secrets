#!/usr/bin/env bash
set -euo pipefail

NAMESPACE="secrets"
DB_NAME_DEFAULT="secrets"
DB_HOST_DEFAULT="postgres"
DB_PORT_DEFAULT="5432"

echo "== Secrets bootstrap =="

read -rp "Database username: " DB_USER
read -rsp "Database password: " DB_PASS
echo
read -rp "Database name [$DB_NAME_DEFAULT]: " DB_NAME
read -rp "Database host [$DB_HOST_DEFAULT]: " DB_HOST
read -rp "Database port [$DB_PORT_DEFAULT]: " DB_PORT

DB_NAME="${DB_NAME:-$DB_NAME_DEFAULT}"
DB_HOST="${DB_HOST:-$DB_HOST_DEFAULT}"
DB_PORT="${DB_PORT:-$DB_PORT_DEFAULT}"

DATABASE_URL="postgres://${DB_USER}:${DB_PASS}@${DB_HOST}:${DB_PORT}/${DB_NAME}"

echo
echo "Creating namespace '${NAMESPACE}' (if missing)..."
kubectl get namespace "$NAMESPACE" >/dev/null 2>&1 || \
  kubectl create namespace "$NAMESPACE"

echo "Creating / updating database-secret..."
kubectl create secret generic database-secret \
  --namespace "$NAMESPACE" \
  --from-literal=DATABASE_URL="$DATABASE_URL" \
  --dry-run=client -o yaml | kubectl apply -f -

echo "Generating TOKEN_PEPPER..."
TOKEN_PEPPER="$(openssl rand -hex 32)"

echo "Creating / updating token-secret..."
kubectl create secret generic token-secret \
  --namespace "$NAMESPACE" \
  --from-literal=TOKEN_PEPPER="$TOKEN_PEPPER" \
  --dry-run=client -o yaml | kubectl apply -f -

echo
echo "✔ Done"
echo
echo "Secrets created in namespace '${NAMESPACE}':"
echo "  - database-secret (DATABASE_URL)"
echo "  - token-secret (TOKEN_PEPPER)"
