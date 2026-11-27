import {
  SecretsManagerClient,
  GetSecretValueCommand,
} from '@aws-sdk/client-secrets-manager';

export async function loadSecrets() {
  const client = new SecretsManagerClient({
    region: 'eu-north-1',
  });

  const response = await client.send(
    new GetSecretValueCommand({
      SecretId: 'nestjs-prod-secrets',
    }),
  );

  if (!response.SecretString) {
    throw new Error('AWS SecretString is empty');
  }

  const secrets = JSON.parse(response.SecretString);

  Object.assign(process.env, secrets);
}
