import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useOutletContext } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { components } from '@personal-finance/api-client';
import { Button } from '../../components/ui/button';
import { ConnectionError, LoadingState } from '../../components/ui/feedback';
import { api } from '../../lib/api';
import { requireData, requireSuccess } from '../../lib/api-error';
import { formatTimestamp } from '../../i18n/dates';
import { currentSessionId } from '../../app/query-client';
import type { Session } from './session';

function CopyField({
  label,
  value,
  multiline = false,
}: {
  label: string;
  value: string;
  multiline?: boolean;
}) {
  const { t } = useTranslation('integrations');
  const [feedback, setFeedback] = useState('');
  return (
    <div className="form-field">
      <label>
        {label}
        <textarea
          readOnly
          value={value}
          rows={multiline ? 7 : 2}
          onFocus={(event) => event.target.select()}
          spellCheck={false}
        />
      </label>
      <Button
        variant="outline"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setFeedback('copied');
          } catch {
            setFeedback('copyManually');
          }
        }}
      >
        {t('copy')}
      </Button>
      {feedback && <span role="status">{t(feedback)}</span>}
    </div>
  );
}

export function IntegrationsPage() {
  const session = useOutletContext<Session>();
  return (
    <>
      <McpSettings key={session.sessionId} session={session} />
      <CoinMarketCapSettings />
    </>
  );
}

function CoinMarketCapSettings() {
  const { t } = useTranslation('integrations');
  const status = useQuery({
    queryKey: ['integrations', 'coinmarketcap'],
    queryFn: async ({ signal }) =>
      requireData(await api.GET('/api/v1/integrations/coinmarketcap', { signal })),
    staleTime: 60_000,
  });

  return (
    <section className="planning-panel settings-panel integration-settings-panel">
      <h2>{t('coinMarketCapTitle')}</h2>
      <p>{t('coinMarketCapExplanation')}</p>
      <p>{t('coinMarketCapPurpose')}</p>
      {status.isPending && <LoadingState />}
      {status.isError && <ConnectionError inline retry={() => void status.refetch()} />}
      {status.data && (
        <p>
          <strong>
            {t(status.data.configured ? 'coinMarketCapConfigured' : 'coinMarketCapMissing')}
          </strong>
        </p>
      )}
    </section>
  );
}

function McpSettings({ session }: { session: Session }) {
  const { t } = useTranslation(['integrations', 'security']);
  const [write, setWrite] = useState(false);
  const [secret, setSecret] = useState<components['schemas']['McpSecretDto'] | null>(null);
  const status = useQuery({
    queryKey: ['integrations', 'mcp', session.sessionId],
    queryFn: async ({ signal }) =>
      requireData(await api.GET('/api/v1/integrations/mcp', { signal })),
    staleTime: 0,
  });
  const params = { header: { 'X-CSRF-Token': session.csrfToken } };
  const change = useMutation({
    mutationFn: async (id: string | null) => {
      if (id) {
        requireSuccess(
          await api.DELETE('/api/v1/integrations/mcp/{id}', {
            params: { ...params, path: { id } },
          }),
        );
        setSecret(null);
        setWrite(false);
      } else {
        const issued = requireData(
          await api.POST('/api/v1/integrations/mcp', { params, body: { write } }),
        );
        if (currentSessionId() === session.sessionId) setSecret(issued);
      }
    },
    onSettled: async () => {
      if (currentSessionId() === session.sessionId) await status.refetch();
    },
  });
  const url = new URL('/api/v1/mcp', window.location.origin).href;
  const exampleUrl = 'https://localhost_or_ip_server/api/v1/mcp';
  const openCode = JSON.stringify(
    {
      $schema: 'https://opencode.ai/config.json',
      mcp: {
        servers: {
          'personal-finance': {
            type: 'remote',
            protocol: 'legacy',
            url: exampleUrl,
            oauth: false,
            headers: { Authorization: 'Bearer {env:PERSONAL_FINANCE_MCP_TOKEN}' },
          },
        },
      },
    },
    null,
    2,
  );
  const codex = `[mcp_servers.personal-finance]\nurl = "${exampleUrl}"\nbearer_token_env_var = "PERSONAL_FINANCE_MCP_TOKEN"`;
  const claudeCode = JSON.stringify(
    {
      mcpServers: {
        'personal-finance': {
          type: 'http',
          url: exampleUrl,
          headers: { Authorization: 'Bearer ${PERSONAL_FINANCE_MCP_TOKEN}' },
        },
      },
    },
    null,
    2,
  );
  const data = status.data;
  return (
    <>
      <header className="private-page-heading">
        <h1>{t('title')}</h1>
      </header>
      <section className="planning-panel settings-panel mcp-settings integration-settings-panel">
        <h2>{t('agentAccess')}</h2>
        <p>{t('explanation')}</p>
        {status.isPending && <LoadingState />}
        {status.isError && <ConnectionError inline retry={() => void status.refetch()} />}
        {secret && (secret.id === data?.id || status.isFetching || status.isError) && (
          <CopyField label={t('secret')} value={secret.token} />
        )}
        {data && (
          <>
            <p>
              <strong>
                {t(data.id ? (data.write ? 'enabledWrite' : 'enabledRead') : 'disabled')}
              </strong>
            </p>
            {data.createdAt && (
              <p>{t('security:created', { date: formatTimestamp(data.createdAt, true) })}</p>
            )}
            {data.id && (
              <p>
                {data.lastUsedAt
                  ? t('security:lastSeen', { date: formatTimestamp(data.lastUsedAt, true) })
                  : t('neverUsed')}
              </p>
            )}
            {!data.id && (
              <label>
                <input
                  type="checkbox"
                  checked={write}
                  disabled={change.isPending}
                  onChange={(event) => setWrite(event.target.checked)}
                />{' '}
                {t('allowWrites')}
              </label>
            )}
            <Button
              disabled={change.isPending || status.isError}
              onClick={() => change.mutate(data.id)}
            >
              {t(data.id ? 'disable' : 'enable')}
            </Button>
            {change.isError && <p role="alert">{t('security:actionError')}</p>}
            {data.id && (
              <>
                <CopyField label={t('endpoint')} value={url} />
                <p>{t('instructions')}</p>
                <details>
                  <summary>Claude Code (Anthropic) · .mcp.json</summary>
                  <CopyField label={t('configuration')} value={claudeCode} multiline />
                </details>
                <details>
                  <summary>Codex (OpenAI) · config.toml</summary>
                  <CopyField label={t('configuration')} value={codex} multiline />
                </details>
                <details>
                  <summary>OpenCode · opencode.jsonc</summary>
                  <CopyField label={t('configuration')} value={openCode} multiline />
                </details>
                <p>{t('example')}</p>
              </>
            )}
          </>
        )}
      </section>
    </>
  );
}
