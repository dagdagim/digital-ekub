{{- define "ekub.fullname" -}}
{{- if contains .Chart.Name .Release.Name -}}{{ .Release.Name | trunc 50 | trimSuffix "-" }}{{- else -}}{{ printf "%s-%s" .Release.Name .Chart.Name | trunc 50 | trimSuffix "-" }}{{- end -}}
{{- end -}}

{{/* kebab-case workload name: apiAdmin -> api-admin */}}
{{- define "ekub.component" -}}{{ regexReplaceAll "([a-z])([A-Z])" . "${1}-${2}" | lower }}{{- end -}}

{{- define "ekub.labels" -}}
app.kubernetes.io/name: {{ .Chart.Name }}
app.kubernetes.io/instance: {{ .Release.Name }}
app.kubernetes.io/version: {{ .Values.image.tag | quote }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
helm.sh/chart: {{ printf "%s-%s" .Chart.Name .Chart.Version }}
{{- end -}}

{{/* selector labels for one workload: (dict "ctx" $ "name" "api") */}}
{{- define "ekub.selector" -}}
app.kubernetes.io/instance: {{ .ctx.Release.Name }}
app.kubernetes.io/component: {{ include "ekub.component" .name }}
{{- end -}}

{{- define "ekub.image" -}}
{{- $tag := required "image.tag is required (the release's image tag)" .ctx.Values.image.tag -}}
{{ printf "%s/digital-ekub-%s:%s" .ctx.Values.image.registry .image $tag }}
{{- end -}}

{{/* the API/worker environment: shared config + the env secret + secret files */}}
{{- define "ekub.apiEnvFrom" -}}
- configMapRef:
    name: {{ include "ekub.fullname" . }}-config
- secretRef:
    name: {{ .Values.secrets.env }}
{{- end -}}
