// Deployment platforms may set AWS_REGION to the function's own region.
export function bedrockRegion(env = process.env) {
  const region =
    env.BRAINBOLT_BEDROCK_REGION?.trim() ||
    env.AWS_REGION?.trim() ||
    env.AWS_DEFAULT_REGION?.trim();
  if (!region) throw Object.assign(new Error("Missing Bedrock region"), { name: "MissingRegion" });
  return region;
}

// Only persist allowlisted categories. SDK messages can contain account details.
export function failureStage(error: unknown) {
  const cause = error instanceof Error ? (error.cause ?? error) : error;
  const name = cause instanceof Error ? cause.name : "";
  switch (name) {
    case "MissingRegion":
      return "generation_region";
    case "CredentialsProviderError":
    case "ExpiredTokenException":
    case "InvalidSignatureException":
    case "UnrecognizedClientException":
      return "generation_credentials";
    case "AccessDeniedException":
      return "generation_access";
    case "ResourceNotFoundException":
      return "generation_model";
    case "ValidationException":
      return "generation_request";
    default:
      return "generation";
  }
}
