<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Okjt\Kit\Revisions\RecordsRevisions;
use Okjt\Kit\Workspace\BelongsToWorkspace;

/**
 * The starter module: notes in a workspace. Copy it for your own: scoped to
 * the current workspace (BelongsToWorkspace), every change kept in version
 * history (RecordsRevisions), under the dashboard module "notes".
 */
class Note extends Model
{
    use BelongsToWorkspace, RecordsRevisions;

    protected string $revisionModule = 'notes';

    protected $fillable = ['title', 'body'];
}
