<?php

namespace App\Signing;

/**
 * The licence's wording, frozen into every version so the fingerprint covers
 * the exact text someone signed.
 *
 * TODO(legal review): the advocate's practice approves the licence and
 * release wording, and decides how documents are issued. Until then every
 * version carries this placeholder, marked as such, and the signing page
 * says so.
 */
class LicenceWording
{
    public static function current(): array
    {
        return [
            'status' => 'placeholder',
            'reference' => 'draft-0',
            'text' => 'The final licence wording is waiting on a legal review. Until it is approved, this version records the plan everyone agreed to: the work, where it may run and for how long, and each person’s fee.',
        ];
    }
}
