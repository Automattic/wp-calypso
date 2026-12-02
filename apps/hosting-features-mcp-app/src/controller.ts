import { App } from '@modelcontextprotocol/ext-apps';
import { getPhase, getPreview, readToolData, shouldPoll, updateActivationData } from './state';
import type { ActivationData } from './state';
import type {
	HostingFeaturesActivationCardProps,
	HostingFeaturesSitePreview,
} from '@automattic/agents-manager/hosting-features-activation-card';

type ViewState = Pick<
	HostingFeaturesActivationCardProps,
	'preview' | 'phase' | 'disabled' | 'error'
>;

const STATUS_INTERVAL = 3000;
const MAX_STATUS_INTERVAL = 30000;

export class HostingActivationController {
	private readonly app = new App(
		{ name: 'wpcom-hosting-activation', version: '1.0.0' },
		{},
		{ strict: true, webMcpBridge: false, autoResize: true }
	);
	private readonly listeners = new Set< () => void >();
	private data: ActivationData | null = null;
	private canCallTools = false;
	private busy = false;
	private starting = false;
	private startOutcomeUnknown = false;
	private startRequested = false;
	private error = '';
	private verifyPolls = 0;
	private notStartedPolls = 0;
	private pollDelay = STATUS_INTERVAL;
	private pollInFlight = false;
	private pollStopped = false;
	private disposed = false;
	private timer: ReturnType< typeof setTimeout > | null = null;

	constructor() {
		this.app.addEventListener( 'toolresult', ( result ) => this.applyInitialResult( result ) );
	}

	subscribe = ( listener: () => void ) => {
		this.listeners.add( listener );
		return () => {
			this.listeners.delete( listener );
		};
	};

	snapshot = (): ViewState => ( {
		preview: getPreview( this.data ),
		phase: getPhase( this.data, this.starting, this.startOutcomeUnknown, this.verifyPolls ),
		disabled: ! this.canCallTools || this.busy,
		error: this.error,
	} );

	private emit() {
		for ( const listener of this.listeners ) {
			listener();
		}
	}

	async connect() {
		try {
			await this.app.connect();
			if ( this.disposed ) {
				return;
			}
			this.canCallTools = !! this.app.getHostCapabilities()?.serverTools;
			if ( ! this.canCallTools ) {
				this.error = 'This client cannot complete the hosting features review.';
			}
			this.emit();
			this.resume();
		} catch {
			this.error = 'The hosting features review could not connect. Reopen it and try again.';
			this.emit();
		}
	}

	private applyInitialResult( result: unknown ) {
		if ( this.disposed || this.busy || this.startRequested ) {
			return;
		}
		try {
			const data = updateActivationData( readToolData( result ) );
			if ( ! getPreview( data ) ) {
				throw new Error( 'The site details could not be read. Reopen the review and try again.' );
			}
			this.data = data;
			this.verifyPolls = 0;
			this.notStartedPolls = 0;
			this.pollDelay = STATUS_INTERVAL;
			this.pollStopped = false;
			this.startOutcomeUnknown = false;
			this.error = '';
			this.emit();
			this.resume();
		} catch ( error ) {
			this.error = error instanceof Error ? error.message : 'The site details could not be read.';
			this.emit();
		}
	}

	private async callTool( name: string, arguments_: Record< string, unknown > ) {
		return readToolData( await this.app.callServerTool( { name, arguments: arguments_ } ) );
	}

	async activate(
		addresses: Pick< HostingFeaturesSitePreview, 'currentAddress' | 'resultingAddress' >
	) {
		if (
			this.disposed ||
			this.busy ||
			this.startRequested ||
			! this.canCallTools ||
			! this.data?.eligible ||
			this.data.state !== 'not_started' ||
			this.data.prerequisites.length > 0
		) {
			return;
		}
		const current = this.data;
		if (
			addresses.currentAddress !== current.currentAddress ||
			addresses.resultingAddress !== current.resultingAddress
		) {
			this.error = 'The site address changed. Reopen the review before trying again.';
			this.emit();
			return;
		}

		this.busy = true;
		this.starting = true;
		this.error = '';
		this.emit();
		try {
			const prepared = await this.callTool( 'wpcom-hosting-activation-prepare', {
				wpcom_site: current.siteId,
			} );
			if (
				prepared.current_address !== current.currentAddress ||
				prepared.resulting_address !== current.resultingAddress ||
				typeof prepared.confirmation_token !== 'string' ||
				! prepared.confirmation_token
			) {
				this.data = { ...current, eligible: false };
				throw new Error( 'The site details changed. Reopen the review before trying again.' );
			}

			this.startRequested = true;
			const started = await this.callTool( 'wpcom-hosting-activation-start', {
				wpcom_site: current.siteId,
				confirm_site_id: Number( current.siteId ),
				confirm_current_address: current.currentAddress,
				confirm_resulting_address: current.resultingAddress,
				confirmation_token: prepared.confirmation_token,
			} );
			if (
				! Number.isSafeInteger( started.transfer_id ) ||
				Number( started.transfer_id ) <= 0 ||
				started.current_address !== current.currentAddress ||
				started.resulting_address !== current.resultingAddress
			) {
				throw new Error( 'The activation response could not be confirmed. Checking site status.' );
			}
			this.data = updateActivationData( started, {
				...current,
				eligible: false,
				state: 'in_progress',
				transferId: null,
			} );
			this.startOutcomeUnknown = false;
			this.pollDelay = STATUS_INTERVAL;
		} catch ( error ) {
			this.error =
				error instanceof Error ? error.message : 'Hosting features could not be activated.';
			if ( this.startRequested ) {
				this.data = { ...current, eligible: false, state: 'uncertain', transferId: null };
				this.startOutcomeUnknown = true;
			}
		} finally {
			this.starting = false;
			this.busy = false;
			this.emit();
			if ( this.startRequested ) {
				void this.poll();
			}
		}
	}

	private stopTimer() {
		if ( this.timer ) {
			clearTimeout( this.timer );
			this.timer = null;
		}
	}

	private schedulePoll() {
		this.stopTimer();
		if (
			this.disposed ||
			this.pollStopped ||
			this.pollInFlight ||
			! this.canCallTools ||
			document.hidden ||
			! shouldPoll( this.data, this.verifyPolls )
		) {
			return;
		}
		this.timer = setTimeout( () => void this.poll(), this.pollDelay );
	}

	private async poll() {
		if (
			this.disposed ||
			this.pollStopped ||
			this.pollInFlight ||
			! this.canCallTools ||
			! this.data?.siteId
		) {
			return;
		}
		this.stopTimer();
		this.pollInFlight = true;
		const siteId = this.data.siteId;
		try {
			const status = await this.callTool( 'wpcom-hosting-activation-status', {
				wpcom_site: siteId,
			} );
			if ( this.disposed || this.data?.siteId !== siteId ) {
				return;
			}
			if ( status.state === 'not_started' && ++this.notStartedPolls <= 5 ) {
				return;
			}
			if (
				( status.site_id !== undefined && String( status.site_id ) !== siteId ) ||
				( this.data.transferId &&
					status.transfer_id !== null &&
					status.transfer_id !== undefined &&
					String( status.transfer_id ) !== this.data.transferId )
			) {
				this.pollStopped = true;
				this.data = { ...this.data, state: 'uncertain' };
				throw new Error( 'The site status changed. Reopen the review to check its latest state.' );
			}
			if ( status.state === 'not_started' ) {
				this.pollStopped = true;
				this.data = { ...this.data, state: 'failed' };
				throw new Error( 'Hosting features are not active. Reopen the review to check the site.' );
			}
			this.notStartedPolls = 0;
			this.data = updateActivationData( status, this.data );
			this.verifyPolls =
				this.data.state === 'completed' && ! this.data.pluginInstallAvailable
					? this.verifyPolls + 1
					: 0;
			this.startOutcomeUnknown = false;
			this.pollDelay = STATUS_INTERVAL;
			this.error = '';
			this.emit();
		} catch ( error ) {
			if ( ! this.disposed ) {
				this.error =
					error instanceof Error ? error.message : 'The site status could not be checked.';
				this.pollDelay = Math.min( this.pollDelay * 2, MAX_STATUS_INTERVAL );
				this.emit();
			}
		} finally {
			this.pollInFlight = false;
			this.schedulePoll();
		}
	}

	resume() {
		if ( document.hidden ) {
			this.stopTimer();
		} else {
			this.schedulePoll();
		}
	}

	dispose() {
		this.disposed = true;
		this.stopTimer();
		void this.app.close();
	}
}
