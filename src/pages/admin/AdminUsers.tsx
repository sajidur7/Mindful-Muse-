import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAdminUsers, useBlockUser, useAdminUserRoles, useSetUserRole, useDeleteUser, useTransferSuperAdmin } from '@/hooks/useSupabase';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Search, Ban, CheckCircle, ShieldCheck, Shield, UserIcon, Eye, MoreHorizontal, UserPlus, UserMinus, Trash2, Crown } from 'lucide-react';
import { toast } from 'sonner';
import { matchesListSearch } from '@/lib/listSearch';

export default function AdminUsers() {
  const navigate = useNavigate();
  const { isSuperAdmin, signOut } = useAuth();
  const { data: users = [], isLoading, isFetching } = useAdminUsers();
  const { data: userRoles = [] } = useAdminUserRoles();
  const blockUser = useBlockUser();
  const setUserRole = useSetUserRole();
  const deleteUser = useDeleteUser();
  const transferSuperAdmin = useTransferSuperAdmin();
  const [search, setSearch] = useState('');
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [userToDelete, setUserToDelete] = useState<{ id: string; name: string } | null>(null);
  const [transferDialogOpen, setTransferDialogOpen] = useState(false);
  const [userToTransfer, setUserToTransfer] = useState<{ id: string; name: string } | null>(null);

  const filtered = users.filter((u) =>
    matchesListSearch(search, [
      u.full_name,
      u.email,
      u.trusted_email,
      u.trusted_phone,
    ]),
  );

  const showInitialLoading = isLoading && !users.length;

  const getUserRole = (userId: string) => {
    const roles = userRoles.filter(r => r.user_id === userId).map(r => r.role);
    if (roles.includes('super_admin')) return 'super_admin';
    if (roles.includes('admin')) return 'admin';
    return 'user';
  };

  const handleToggleBlock = async (userId: string, currentlyBlocked: boolean, userRole: string) => {
    if (userRole === 'super_admin') {
      toast.error('Cannot block a super admin');
      return;
    }
    await blockUser.mutateAsync({ userId, block: !currentlyBlocked });
    toast.success(currentlyBlocked ? 'User unblocked' : 'User blocked');
  };

  const handleToggleAdmin = async (userId: string, currentRole: string) => {
    if (currentRole === 'super_admin') {
      toast.error('Cannot modify super admin role');
      return;
    }
    const newRole = currentRole === 'admin' ? 'user' : 'admin';
    await setUserRole.mutateAsync({ userId, role: newRole });
    toast.success(newRole === 'admin' ? 'Admin role granted' : 'Admin role removed');
  };

  const handleDeleteUser = async () => {
    if (!userToDelete) return;
    try {
      await deleteUser.mutateAsync(userToDelete.id);
      toast.success('User deleted successfully');
      setDeleteDialogOpen(false);
      setUserToDelete(null);
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete user');
    }
  };

  const handleTransferSuperAdmin = async () => {
    if (!userToTransfer) return;
    try {
      await transferSuperAdmin.mutateAsync(userToTransfer.id);
      toast.success(`Super Admin transferred to ${userToTransfer.name}. You are now an Admin.`);
      setTransferDialogOpen(false);
      setUserToTransfer(null);
      // Force reload auth state since current user's role changed
      window.location.reload();
    } catch (err: any) {
      toast.error(err.message || 'Failed to transfer super admin');
    }
  };

  const openDeleteDialog = (userId: string, userName: string) => {
    setUserToDelete({ id: userId, name: userName });
    setDeleteDialogOpen(true);
  };

  const openTransferDialog = (userId: string, userName: string) => {
    setUserToTransfer({ id: userId, name: userName });
    setTransferDialogOpen(true);
  };

  const getRoleBadge = (role: string) => {
    if (role === 'super_admin') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/15 text-primary text-xs font-bold">
          <ShieldCheck className="h-3 w-3" /> Super Admin
        </span>
      );
    }
    if (role === 'admin') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 text-primary text-xs font-medium">
          <Shield className="h-3 w-3" /> Admin
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-muted text-muted-foreground text-xs font-medium">
        <UserIcon className="h-3 w-3" /> User
      </span>
    );
  };

  const renderDropdownItems = (userId: string, userRole: string, userName: string, email: string) => (
    <>
      <DropdownMenuItem onClick={() => navigate(`/admin/users/${userId}`)}>
        <Eye className="h-4 w-4 mr-2" /> View Analytics
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      {isSuperAdmin && userRole !== 'super_admin' && (
        <>
          <DropdownMenuItem onClick={() => handleToggleAdmin(userId, userRole)}>
            {userRole === 'admin' ? (
              <><UserMinus className="h-4 w-4 mr-2" /> Remove Admin</>
            ) : (
              <><UserPlus className="h-4 w-4 mr-2" /> Make Admin</>
            )}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => openTransferDialog(userId, userName || email || 'Unknown')}>
            <Crown className="h-4 w-4 mr-2" /> Transfer Super Admin
          </DropdownMenuItem>
        </>
      )}
      {userRole !== 'super_admin' && (
        <DropdownMenuItem 
          onClick={() => handleToggleBlock(userId, users.find(u => u.user_id === userId)?.is_blocked || false, userRole)}
          className={users.find(u => u.user_id === userId)?.is_blocked ? '' : 'text-destructive focus:text-destructive'}
        >
          <Ban className="h-4 w-4 mr-2" /> {users.find(u => u.user_id === userId)?.is_blocked ? 'Unblock User' : 'Block User'}
        </DropdownMenuItem>
      )}
      {userRole !== 'super_admin' && (
        <>
          <DropdownMenuSeparator />
          <DropdownMenuItem 
            onClick={() => openDeleteDialog(userId, userName || email || 'Unknown')}
            className="text-destructive focus:text-destructive"
          >
            <Trash2 className="h-4 w-4 mr-2" /> Delete User
          </DropdownMenuItem>
        </>
      )}
    </>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h2 className="font-sans font-semibold text-xl">
          Users ({users.length})
          {isFetching && users.length > 0 && (
            <span className="ml-2 text-xs font-normal text-muted-foreground">Refreshing…</span>
          )}
        </h2>
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search users..." className="pl-9" />
        </div>
      </div>

      {showInitialLoading ? (
        <div className="flex justify-center py-12"><div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" /></div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="card-journal overflow-hidden hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border/50">
                    <th className="text-left p-4 font-medium text-muted-foreground">Name</th>
                    <th className="text-left p-4 font-medium text-muted-foreground">Email</th>
                    <th className="text-left p-4 font-medium text-muted-foreground">Wellness Contact</th>
                    <th className="text-left p-4 font-medium text-muted-foreground">Role</th>
                    <th className="text-left p-4 font-medium text-muted-foreground">Status</th>
                    <th className="text-left p-4 font-medium text-muted-foreground">Joined</th>
                    <th className="text-right p-4 font-medium text-muted-foreground">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((user, i) => {
                    const userRole = getUserRole(user.user_id);
                    return (
                      <motion.tr
                        key={user.id}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ delay: i * 0.03 }}
                        className="border-b border-border/30 last:border-0"
                      >
                        <td className="p-4 font-medium">{user.full_name || '—'}</td>
                        <td className="p-4 text-muted-foreground">{user.email || '—'}</td>
                        <td className="p-4 text-muted-foreground text-xs">
                          {user.trusted_email || user.trusted_phone || <span className="text-muted-foreground/50">N/A</span>}
                        </td>
                        <td className="p-4">{getRoleBadge(userRole)}</td>
                        <td className="p-4">
                          {user.is_blocked ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-destructive/10 text-destructive text-xs font-medium">
                              <Ban className="h-3 w-3" /> Blocked
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 text-primary text-xs font-medium">
                              <CheckCircle className="h-3 w-3" /> Active
                            </span>
                          )}
                        </td>
                        <td className="p-4 text-muted-foreground">
                          {new Date(user.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                        </td>
                        <td className="p-4 text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button size="sm" variant="ghost" className="h-8 w-8 p-0">
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              {renderDropdownItems(user.user_id, userRole, user.full_name || '', user.email || '')}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </td>
                      </motion.tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden space-y-3">
            {filtered.map((user, i) => {
              const userRole = getUserRole(user.user_id);
              return (
                <motion.div
                  key={user.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.03 }}
                  className="card-journal p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="font-medium truncate">{user.full_name || '—'}</p>
                      <p className="text-sm text-muted-foreground truncate">{user.email || '—'}</p>
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button size="sm" variant="ghost" className="h-8 w-8 p-0 shrink-0">
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {renderDropdownItems(user.user_id, userRole, user.full_name || '', user.email || '')}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {getRoleBadge(userRole)}
                    {user.is_blocked ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-destructive/10 text-destructive text-xs font-medium">
                        <Ban className="h-3 w-3" /> Blocked
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 text-primary text-xs font-medium">
                        <CheckCircle className="h-3 w-3" /> Active
                      </span>
                    )}
                  </div>
                  <div className="mt-3 pt-3 border-t border-border/30 text-xs text-muted-foreground space-y-1">
                    <p><span className="font-medium">Wellness:</span> {user.trusted_email || user.trusted_phone || 'N/A'}</p>
                    <p><span className="font-medium">Joined:</span> {new Date(user.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</p>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </>
      )}

      {/* Delete User Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete User</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete <strong>{userToDelete?.name}</strong>? This will permanently remove their account and all associated data.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteUser}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleteUser.isPending}
            >
              {deleteUser.isPending ? 'Deleting...' : 'Delete User'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Transfer Super Admin Dialog */}
      <AlertDialog open={transferDialogOpen} onOpenChange={setTransferDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <Crown className="h-5 w-5 text-primary" /> Transfer Super Admin
            </AlertDialogTitle>
            <AlertDialogDescription className="space-y-2">
              <span>Are you sure you want to transfer Super Admin to <strong>{userToTransfer?.name}</strong>?</span>
              <br /><br />
              <span className="font-medium text-foreground">This action will:</span>
              <ul className="list-disc ml-4 mt-1 space-y-1">
                <li><strong>{userToTransfer?.name}</strong> will become the new Super Admin</li>
                <li>You will be demoted to Admin</li>
                <li>This cannot be undone by you</li>
              </ul>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleTransferSuperAdmin}
              disabled={transferSuperAdmin.isPending}
            >
              {transferSuperAdmin.isPending ? 'Transferring...' : 'Confirm Transfer'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
