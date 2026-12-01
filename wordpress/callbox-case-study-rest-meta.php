<?php
/**
 * Plugin Name: Callbox Case Study REST Meta
 * Description: Lets the Callbox Case Study Generator write the Yoast SEO title, meta description and focus keyword of case study draft pages over the REST API.
 * Version: 1.0.0
 *
 * Install: copy this file to wp-content/mu-plugins/ on cms.callboxinc.com (must-use plugins load
 * automatically; no activation needed).
 *
 * Why: Yoast stores these as protected post meta (keys starting with "_"), which the REST API
 * neither shows nor accepts unless they are registered. This registers only these three keys, only
 * for pages, and only for users who can edit that page (the generator's Application Password user).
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
