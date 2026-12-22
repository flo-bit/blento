<script module lang="ts">
	export const shareDialog = '';
</script>

<script lang="ts">
	import { Button } from '@atmo-dev/kit';
</script>

<Button onclick={() => parent.postMessage('view', location.origin)}>View website</Button>
