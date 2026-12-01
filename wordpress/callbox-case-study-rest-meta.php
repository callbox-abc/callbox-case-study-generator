<?php
/**
 * Plugin Name: Callbox Case Study REST Meta
 * Description: Lets the Callbox Case Study Generator write the Yoast SEO title, meta description and focus keyword of case study draft pages over the REST API, and send its "Case Study of the Week is ready" email through the CMS's mailer.
 * Version: 1.1.0
 *
 * Install: copy this file to wp-content/mu-plugins/ on cms.callboxinc.com (must-use plugins load
 * automatically; no activation needed).
 *
 * Why: Yoast stores these as protected post meta (keys starting with "_"), which the REST API
 * neither shows nor accepts unless they are registered. This registers only these three keys, only
 * for pages, and only for users who can edit that page (the generator's Application Password user).
 *
 * 1.1.0: POST /wp-json/callbox/v1/notify sends the generator's "draft is ready" email with
 * wp_mail (the CMS's own mailer, as for password resets), so the app needs no email service or
 * DNS setup. Only for users who can edit pages, only to @callboxinc.com addresses, at most 20
 * emails an hour.
 */

if (!defined('ABSPATH')) {
    exit;
}

add_action('init', function () {
    $keys = array(
        '_yoast_wpseo_title'    => 'Yoast SEO title',
        '_yoast_wpseo_metadesc' => 'Yoast meta description',
        '_yoast_wpseo_focuskw'  => 'Yoast focus keyword',
    );
    foreach ($keys as $key => $description) {
        register_post_meta('page', $key, array(
            'type'              => 'string',
            'description'       => $description,
            'single'            => true,
            'show_in_rest'      => true,
            'sanitize_callback' => 'sanitize_text_field',
            'auth_callback'     => function ($allowed, $meta_key, $post_id) {
                return current_user_can('edit_post', $post_id);
            },
        ));
    }
});

const CALLBOX_NOTIFY_DOMAIN = 'callboxinc.com';
const CALLBOX_NOTIFY_PER_HOUR = 20;

add_action('rest_api_init', function () {
    register_rest_route('callbox/v1', '/notify', array(
        'methods'             => 'POST',
        'permission_callback' => function () {
            return current_user_can('edit_pages');
        },
        'callback'            => 'callbox_case_study_notify',
    ));
});

function callbox_case_study_notify(WP_REST_Request $request) {
    $to = array();
    foreach ((array) $request->get_param('to') as $address) {
        $address = strtolower(sanitize_email((string) $address));
        if (!$address || !is_email($address)) {
            continue;
        }
        $parts = explode('@', $address);
        if (strtolower((string) end($parts)) === CALLBOX_NOTIFY_DOMAIN) {
            $to[] = $address;
        }
    }
    $to = array_slice(array_values(array_unique($to)), 0, 10);
    if (!$to) {
        return new WP_Error('callbox_notify_to', 'No @' . CALLBOX_NOTIFY_DOMAIN . ' recipients.', array('status' => 400));
    }
    $subject = sanitize_text_field((string) $request->get_param('subject'));
    $html    = (string) $request->get_param('html');
    $text    = (string) $request->get_param('text');
    if ($subject === '' || $html === '') {
        return new WP_Error('callbox_notify_body', 'Subject and html are required.', array('status' => 400));
    }

    $sent = (int) get_transient('callbox_notify_count');
    if ($sent >= CALLBOX_NOTIFY_PER_HOUR) {
        return new WP_Error('callbox_notify_limit', 'Too many emails this hour.', array('status' => 429));
    }

    $from_name = sanitize_text_field((string) ($request->get_param('from_name') ?: 'Callbox Case Studies'));
    $set_name  = function () use ($from_name) {
        return $from_name;
    };
    $alt_body  = function ($phpmailer) use ($text) {
        if ($text !== '') {
            $phpmailer->AltBody = $text;
        }
    };
    $error = null;
    $catch = function ($wp_error) use (&$error) {
        $error = $wp_error->get_error_message();
    };
    add_filter('wp_mail_from_name', $set_name, 99);
    add_action('phpmailer_init', $alt_body);
    add_action('wp_mail_failed', $catch);
    $ok = wp_mail($to, $subject, $html, array('Content-Type: text/html; charset=UTF-8'));
    remove_filter('wp_mail_from_name', $set_name, 99);
    remove_action('phpmailer_init', $alt_body);
    remove_action('wp_mail_failed', $catch);

    set_transient('callbox_notify_count', $sent + 1, HOUR_IN_SECONDS);
    if (!$ok) {
        return new WP_Error('callbox_notify_failed', $error ?: 'wp_mail could not send the email.', array('status' => 502));
    }
    return array('sent' => true, 'to' => $to);
}
