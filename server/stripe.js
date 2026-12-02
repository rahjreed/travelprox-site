import Stripe from 'stripe';
// Imported only by the server API. Never send this key or SDK instance to the browser.
export function stripeClient(config){return config.configured?new Stripe(config.key,{apiVersion:'2026-11-18.endive',maxNetworkRetries:2,timeout:10000}):null;}
