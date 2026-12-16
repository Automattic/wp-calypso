type PanelEvent = { type: string; [ key: string ]: unknown };
type Handler = ( source: undefined, event: PanelEvent ) => void;

const listeners = new Map< string, Set< Handler > >();

export function listen( handlers: Record< string, Handler[] > ) {
	for ( const [ type, callbacks ] of Object.entries( handlers ) ) {
		const group = listeners.get( type ) ?? new Set< Handler >();
		callbacks.forEach( ( callback ) => group.add( callback ) );
		listeners.set( type, group );
	}
	return () => {
		for ( const [ type, callbacks ] of Object.entries( handlers ) ) {
			callbacks.forEach( ( callback ) => listeners.get( type )?.delete( callback ) );
		}
	};
}

export function emit( event: PanelEvent ) {
	// Existing hosts expect the event in the second argument.
	listeners.get( event.type )?.forEach( ( callback ) => callback( undefined, event ) );
}
