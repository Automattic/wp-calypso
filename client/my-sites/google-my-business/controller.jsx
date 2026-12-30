import GoogleMyBusinessStats from './stats';

export function stats( context, next ) {
	context.primary = <GoogleMyBusinessStats />;

	next();
}
