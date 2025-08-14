# -*- coding: utf-8 -*-

from odoo import api, fields, models, _
import logging
import datetime
import re
from ast import literal_eval
from .config import EmailConfig
from odoo.exceptions import AccessError

EXIT_STATUS = [('Initiated', 'Initiated'), ('Submitted', 'Submitted'), ('Approved', 'Approved'), ('Rejected', 'Rejected'), ('Revoke Submitted', 'Revoke Submitted'), ('Revoked', 'Revoked')]
EXIT_CHECKLIST_STATUS = [('Not Completed', 'Not Completed'), ('Completed', 'Completed')]


class employee_exit_type(models.Model):
    _name = "employee.exit.type"
    _description = "Employee Exit Type"
    _order = "name asc"
    _rec_name = "name"
    
    name = fields.Char('Exit Type', required=True)
    description = fields.Text("Exit Description")
    is_active = fields.Boolean("Active", default=True)
    company_id = fields.Many2one('res.company', "Company", required=True, ondelete='restrict', default=lambda self: self.env.company)
    is_template = fields.Boolean("Use it as template", default=False)

    def read(self, fields=None, offset=0, limit=0, load='_classic_read'):
        # ids=self.ids
        # cr=self.env.cr
        context = self.env.context
        result = super(employee_exit_type, self).read(fields=fields, load=load)
        if 'params' in context and context['params'] and not self.env.user.has_group('hr_xploria.group_hr_xploria_admin'):
            raise AccessError('You are not allowed to access this "Screen" \n Contact your administrator to request access if necessary. ')
        else:
            return result


class employee_exit_workflow_comments(models.Model):
    _name = "employee.exit.workflow.comments"
    _description = "Employee Exit Workflow Comments"
    _order = "create_date desc"
    
    employee_id = fields.Many2one("employee.profile", "Employee", required=True, ondelete='cascade', index=True)
    company_id = fields.Many2one('res.company', "Company", required=True, ondelete='restrict', default=lambda self: self.env.company)
    exit_id = fields.Many2one("employee.exit.data", "Employee Exit", required=True, ondelete='restrict')
    comments = fields.Text("Workflow Comments")
    user_id = fields.Many2one("res.users", "User")
    status = fields.Char("Status")
    
    def read(self, fields=None, offset=0, limit=0, load='_classic_read'):
        result = super(employee_exit_workflow_comments, self).read(fields=fields, load=load)
        for data in result:
            if 'create_date' in data and data['create_date']:
                data['create_date'] = data['create_date'].strftime("%d/%m/%Y")
        return result
    
    
class employee_exit_data(models.Model):
    _name = "employee.exit.data"
    _description = "Employee Exit Management"
    _order = "create_date desc"
    
    employee_id = fields.Many2one("employee.profile", "Employee", required=True, ondelete='cascade', index=True)
    company_id = fields.Many2one('res.company', "Company", required=True, ondelete='restrict', default=lambda self: self.env.company)
    exit_type_id = fields.Many2one("employee.exit.type", "Employee Exit Type", required=True, ondelete='restrict')
    exit_reason = fields.Text("Exit Reason")
    status = fields.Selection(EXIT_STATUS, "Status", default='Initiated', index=True)
    workflow_comments = fields.Char("Workflow Comments")
    relieving_date = fields.Date("Relieving Date")
    submitted_datetime = fields.Datetime("Submitted Datetime")
    approved_datetime = fields.Datetime("Approved Datetime")
    approved_by = fields.Many2one("res.users", "Approved By")
    checklist_status = fields.Selection(EXIT_CHECKLIST_STATUS, "Checklist Status", default='Not Completed')
    checklist_completed_datetime = fields.Datetime("Checklist Completed Datetime")

    @api.model
    def update_checklist_status(self, exit_id):
        exitObj = self.env['employee.exit.data'].browse(exit_id)
        exitObj.write({'checklist_status': 'Completed', 'checklist_completed_datetime': datetime.datetime.utcnow()})
        self.env['employee.exit.workflow.comments'].create({'employee_id': exitObj.employee_id.id, 'exit_id': exitObj.id, 'comments': 'Exit Checklist Completed', 'status': 'Checklist Completed', 'user_id': self.env.user.id})
    
    @api.model
    def get_approval_pending_leave_data(self):
        cr = self._cr
        # employee_leave_obj = self.env['hr.employee.leave'].search_read([('status','=','Submitted')])
        data_fields = ['id', 'employee_internal_id', 'employee_name', 'leave_type', 'submitted_date', 'status']
        cr.execute("""
            SELECT hel.id as id, ep.employee_internal_id, CONCAT_WS(' ',ep.first_name, ep.middle_name, ep.last_name) employee_name, 
            lt.name leave_type, to_char(hel.submitted_datetime,'DD/MM/YYYY') submitted_date, hel.status, hel.id
            FROM employee_exit_data hel
            LEFT JOIN employee_profile ep ON ep.id = hel.employee_id
            LEFT JOIN employee_profile epm ON epm.id = ep.manager_id
            LEFT JOIN employee_exit_type lt ON lt.id = hel.exit_type_id
            --LEFT JOIN res_users ru ON ru.id = hel.approved_by
            WHERE hel.status in ('Submitted','Revoke Submitted') AND ep.company_id = {0}
        """.format(self.env.user.company_id.id))
        employee_exit_obj = cr.dictfetchall()
        return {"data": employee_exit_obj, 'keys': data_fields}

    @api.model
    def reject_employee_exit(self, exit_id, data):
        # cr = self._cr
        mail_corres_obj = self.env['employee.mail.correspondence']
        email_body = data['email_body']
        exitObj = self.env['employee.exit.data'].browse(int(exit_id))
        empObj = exitObj.employee_id
        exitObj.write({'status': 'Rejected', 'approved_by': self.env.user.id, 'workflow_comments': data['workflow_comments']})
        self.env['employee.exit.workflow.comments'].create({'employee_id': exitObj.employee_id.id,
                                                            'exit_id': exitObj.id,
                                                            'comments': data['workflow_comments'],
                                                            'status': 'Rejected',
                                                            'user_id': self.env.user.id
                                                            })
        resignation_email_template = self.env['email.template'].search_read([('name', '=', 'Exit Rejected Email')], ['email_body'])
        if resignation_email_template and resignation_email_template[0]:
            email_subject = resignation_email_template[0]['email_subject']
            if empObj.is_active:
                employeeEmailObj = mail_corres_obj.send_automated_email(email_subject, email_body, empObj.email, '', empObj, trackAudit=True)
            else:
                if empObj.personal_email:
                    employeeEmailObj = mail_corres_obj.send_automated_email(email_subject, email_body, empObj.personal_email, '', empObj, trackAudit=True)

        return True

    @api.model
    def revoke_employee_leave_data(self, data):
        # cr = self._cr
        exitObj = self.env['employee.exit.data'].browse(int(data['exit_id']))
        exitObj.write({'status': 'Revoke Submitted'})
        # exitObj.employee_id.resigning_date = None
        # exitObj.employee_id.relieving_date = None
        self.env['employee.exit.workflow.comments'].create({'employee_id': exitObj.employee_id.id,
                                                            'exit_id': exitObj.id,
                                                            'comments': data['comments'],
                                                            'status': 'Revoke Submitted',
                                                            'user_id': self.env.user.id
                                                            })
        # resignDocObj = self.env['employee.resignation.documents'].search([('employee_id','=',exitObj.employee_id.id)])
        # if resignDocObj:
        #     resignDocObj.unlink()
        return True
    
    @api.model
    def approve_revoke_employee_exit(self, exit_id, data):
        # cr = self._cr
        mail_corres_obj = self.env['employee.mail.correspondence']
        email_body = data['email_body']
        exitObj = self.env['employee.exit.data'].browse(int(exit_id))
        exitObj.write({'status': 'Revoked', 'relieving_date': None, 'checklist_status': 'Not Completed', 'checklist_completed_datetime': None})
        exitObj.employee_id.resigning_date = None
        exitObj.employee_id.relieving_date = None
        empObj = exitObj.employee_id
        self.env['employee.exit.workflow.comments'].create({'employee_id': exitObj.employee_id.id,
                                                            'exit_id': exitObj.id,
                                                            'comments': data['workflow_comments'],
                                                            'status': 'Revoked',
                                                            'user_id': self.env.user.id
                                                           })
        resignDocObj = self.env['employee.resignation.documents'].search([('employee_id', '=', exitObj.employee_id.id)])
        resignation_email_template = self.env['email.template'].search_read([('name', '=', 'Exit Revoke Approved Email')], ['email_body'])
        if resignation_email_template and resignation_email_template[0]:
            email_subject = resignation_email_template[0]['email_subject']
            if empObj.is_active:
                mail_corres_obj.send_automated_email(email_subject, email_body, empObj.email, '', empObj, trackAudit=True)
            else:
                if empObj.personal_email:
                    mail_corres_obj.send_automated_email(email_subject, email_body, empObj.personal_email, '', empObj, trackAudit=True)
        if resignDocObj:
            resignDocObj.unlink()
        return True
    
    @api.model
    def approve_employee_exit(self, exit_id,  data):
        # cr = self._cr
        mail_corres_obj = self.env['employee.mail.correspondence']
        email_body = data['email_body']
        if data['relieving_date']:
            data['relieving_date'] = datetime.datetime.strptime(data['relieving_date'], "%d/%m/%Y")  # .strftime('%Y-%m-%d')
            relieving_date = self.env['employee.mail.correspondence'].custom_strftime('{S} %B %Y', data['relieving_date'])
            email_body = email_body.replace('[[RELIEVING_DATE]]', relieving_date or '')
        exitData = {
                     'status': 'Approved',
                     'approved_datetime': datetime.datetime.utcnow(),
                     'approved_by': self.env.user.id,
                     'relieving_date': data['relieving_date'],
                     'workflow_comments': data['workflow_comments']
                     }
        exitObj = self.env['employee.exit.data'].browse(int(exit_id))
        empObj = exitObj.employee_id
        exitObj.write(exitData)
        exitObj.employee_id.write({'resigning_date': exitObj.submitted_datetime, 'relieving_date': exitObj.relieving_date})
        self.env['employee.profile'].generate_resignation_letter(exitObj.employee_id.id)
        resignation_email_template = self.env['email.template'].search_read([('name', '=', 'Exit Approved Email')], ['email_subject'])
        if resignation_email_template and resignation_email_template[0]:
            email_subject = resignation_email_template[0]['email_subject']
            if empObj.is_active:
                mail_corres_obj.send_automated_email(email_subject, email_body, empObj.email, '', empObj, trackAudit=True)
            else:
                if empObj.personal_email:
                    mail_corres_obj.send_automated_email(email_subject, email_body, empObj.personal_email, '', empObj, trackAudit=True)
        self.env['employee.exit.workflow.comments'].create({'employee_id': exitObj.employee_id.id,
                                                            'exit_id': exitObj.id,
                                                            'comments': data['workflow_comments'],
                                                            'status': 'Approved',
                                                            'user_id': self.env.user.id
                                                            })
        return True

    @api.model
    def get_exit_revoke_approval_email(self, exit_id):
        # cr = self._cr
        dataObj = {}
        exitObj = self.env['employee.exit.data'].search([('id', '=', int(exit_id))])
        empObj = exitObj.employee_id
        dataObj.update({'empObj': empObj, 'exitObj': exitObj})
        mail_corres_obj = self.env['employee.mail.correspondence']
        resignation_email_template = self.env['email.template'].search_read([('name', '=', 'Exit Revoke Approved Email')], ['email_body'])
        if resignation_email_template and resignation_email_template[0]:
            email_body = resignation_email_template[0]['email_body']
            email_body = mail_corres_obj.getEmailDataParsed(email_body or '', dataObj, 'Exit Revoke Approved Email')
            return email_body
        return ''

    @api.model
    def get_exit_reject_email(self, exit_id):
        # cr = self._cr
        # print(exit_id, 'exit_id')
        dataObj = {}
        exitObj = self.env['employee.exit.data'].search([('id', '=', int(exit_id))])
        empObj = exitObj.employee_id
        dataObj.update({'empObj': empObj, 'exitObj': exitObj})
        mail_corres_obj = self.env['employee.mail.correspondence']
        resignation_email_template = self.env['email.template'].search_read([('name', '=', 'Exit Rejected Email')], ['email_body'])
        if resignation_email_template and resignation_email_template[0]:
            email_body = resignation_email_template[0]['email_body']
            email_body = mail_corres_obj.getEmailDataParsed(email_body or '', dataObj, 'Exit Rejected Email')
            return email_body
        return ''

    @api.model
    def get_exit_approval_email(self, exit_id):
        # cr = self._cr
        # print(exit_id, 'exit_id')
        dataObj = {}
        exitObj = self.env['employee.exit.data'].search([('id', '=', int(exit_id))])
        empObj = exitObj.employee_id
        dataObj.update({'empObj': empObj, 'exitObj': exitObj})
        mail_corres_obj = self.env['employee.mail.correspondence']
        resignation_email_template = self.env['email.template'].search_read([('name', '=', 'Exit Approved Email')], ['email_subject', 'email_body'])
        if resignation_email_template and resignation_email_template[0]:
            email_body = resignation_email_template[0]['email_body']
            email_body = mail_corres_obj.getEmailDataParsed(email_body or '', dataObj, 'Exit Approved Email')
            return email_body
        return ''

    @api.model
    def get_exit_management_data(self, data):
        """
        """
        cr = self._cr
        # uid = self.env.uid
        # global_search = {}
        queryCondition = "" 
        # queryOrder = ""
        logging.info('data %s',data)
        if not data:
            data = dict()
        query = """
            SELECT hed.id, ep.employee_internal_id, CONCAT_WS(' ',ep.first_name, ep.middle_name, ep.last_name) as employee_name,
            to_char(hed.create_date,'DD/MM/YYYY') create_date, 
            --to_char(hed.approved_datetime,'DD/MM/YYYY') approved_date,
            to_char(hed.relieving_date,'DD/MM/YYYY') relieving_date,
            lt.name, hed.status,
            (SELECT COALESCE(comments,'') FROM employee_exit_workflow_comments WHERE exit_id = hed.id ORDER BY id DESC LIMIT 1)
            FROM employee_exit_data hed
            LEFT JOIN employee_profile ep ON ep.id = hed.employee_id
            LEFT JOIN employee_exit_type lt ON lt.id = hed.exit_type_id
            WHERE 1=1  AND ep.company_id = {0}
        """.format(self.env.user.company_id.id)
        query += ' %(where)s'
        logging.info('query',query)
        logging.info('data %s',data)
        ir_rule_cond = ' %(where)s'
        search_data = self.env['employee.exit.data']._search([])
        logging.info('search_data %s',search_data)
        prefix_term = lambda prefix, term: ('%s %s' % (prefix, term)) if term else ''
        if not isinstance(search_data, int) and not isinstance(search_data, list):
            from_clause, where_clause, where_clause_params = search_data.get_sql()
            where_str = where_clause and ("  %s" % where_clause) or ''
            where_clause = where_clause.replace(from_clause, 'hed')
            where_clause = "and "+where_clause if where_clause else where_clause
            if where_clause_params and where_clause_params[0] and not isinstance(where_clause_params[0], int):
                if isinstance(where_clause_params[0], int):
                    where_clause_params = where_clause_params[0]
                else:
                    where_clause_params = where_clause_params[0][0]
                where_clause = where_clause.replace('IN %s', '= %s')
                ir_rule_cond = ir_rule_cond % {'where': prefix_term('', where_clause)}
                ir_rule_cond = ir_rule_cond % where_clause_params
                query = query % {'where': prefix_term('', where_clause)}
                query = query % where_clause_params
            else:
                query = query % {'where': prefix_term('', where_clause)}
                query = query % tuple(where_clause_params)
                ir_rule_cond = ir_rule_cond % {'where': prefix_term('', where_clause)}
                ir_rule_cond = ir_rule_cond % tuple(where_clause_params)
        if 'search' in data:
            search_dict = data['search']
            if re.match(r'({).*(})$', search_dict) and len(literal_eval(search_dict)) >= 1:
                queryCondition = ''
                filter_dict = literal_eval(search_dict)
                if 'global_search_value' in filter_dict and filter_dict['global_search_value']:
                    queryCondition += '''
                        AND( CONCAT_WS(' ',ep.first_name, ep.middle_name, ep.last_name)::text ilike '%s'
                            OR CONCAT_WS(' ', ep.first_name, ep.last_name)::text ilike '%s'
                            OR ep.employee_internal_id::text ilike '%s' 
                            OR to_char(hed.create_date,'DD/MM/YYYY')::text ilike '%s'
                            OR to_char(hed.relieving_date,'DD/MM/YYYY')::text ilike '%s'
                            OR lt.name::text ilike '%s'
                        )
                    ''' % ('%'+filter_dict['global_search_value']+'%', '%'+filter_dict['global_search_value']+'%', '%'+filter_dict['global_search_value']+'%', '%'+filter_dict['global_search_value']+'%', '%'+filter_dict['global_search_value']+'%', '%'+filter_dict['global_search_value']+'%')
                if 'status_filter' in filter_dict and filter_dict['status_filter']:
                    status_filter = filter_dict['status_filter']
                    if 'All' in status_filter:
                        status_filter = []
                    if status_filter:
                        queryCondition += ''' AND ( '''
                        if 'Initiated' in status_filter:
                            queryCondition += ''' (hed.status = 'Initiated') or '''
                        if 'Submitted' in status_filter:
                            queryCondition += ''' (hed.status = 'Submitted') or '''
                        if 'Approved' in status_filter:
                            queryCondition += ''' (hed.status = 'Approved') or '''
                        if 'Rejected' in status_filter:
                            queryCondition += ''' (hed.status = 'Rejected') or '''
                        if 'Revoked' in status_filter:
                            queryCondition += ''' (hed.status = 'Revoked')'''
                        
                        queryCondition = queryCondition.strip().strip('or')
                        queryCondition += ''' ) '''
        if data['length'] == -1:
            queryOrder = ''' ORDER BY %s  OFFSET %s  ''' % (data['order'], data['start'])
        else:
            queryOrder = ''' ORDER BY %s  OFFSET %s LIMIT %s ''' % (data['order'], data['start'], data['length'])
        data = self.execute_tree_view(query, queryCondition, queryOrder)
        form_action_id = self.env['ir.actions.client'].sudo().search([('tag', '=', 'hr.xploria.employee.exit.form.view'), ('context', '=', '{}')])
        data['form_action_id'] = form_action_id.id if form_action_id else False
        data['show_create_button'] = True
        cr.execute(""" SELECT COUNT(DISTINCT id), employee_id
            FROM employee_exit_data hed
            WHERE status not in ('Rejected', 'Revoked')
            """ + ir_rule_cond + """
            GROUP BY employee_id;""")
        show_create_button_count = cr.fetchone()
        show_create_button_count = show_create_button_count[0] if show_create_button_count else 0
        if show_create_button_count:
            data['show_create_button'] = False
        logging.info('returning data %s',data)
        return data

    @api.model
    def get_submitted_exit_data(self, id):
        return self.env['employee.exit.data'].search_read([('id', '=', id)], fields=['submitted_datetime'])

    @api.model
    def get_exit_management_details(self, ip_data=None):
        cr = self._cr
        data = dict()
        data['employee_exit_obj'] = []
        # user_company_id = self.env.user.company_id.id
        employee_exit_id = ip_data.get('employee_exit_id', False)
        if employee_exit_id:
            if self.check_employee_record_access(employee_exit_id):
                cr.execute("""
                    SELECT ep.employee_internal_id, CONCAT_WS(' ',ep.first_name, ep.middle_name, ep.last_name) as employee_name,
                        lt.name, hel.status, CONCAT_WS(' ',epm.first_name, epm.middle_name, epm.last_name) as manager_name,
                        lt.id as exit_type_id, hel.exit_reason
                        FROM employee_exit_data hel
                        LEFT JOIN employee_profile ep ON ep.id = hel.employee_id
                        LEFT JOIN employee_profile epm ON epm.id = ep.manager_id
                        LEFT JOIN employee_exit_type lt ON lt.id = hel.exit_type_id
                        WHERE hel.id = {0}
                """.format(employee_exit_id))
                employee_exit_obj = cr.fetchone()
                data['employee_exit_obj'] = employee_exit_obj
                data['employee_workflow_obj'] = self.env['employee.exit.workflow.comments'].search_read([('exit_id', '=', employee_exit_id)])
                return data 
            else:
                data['has_access'] = False
                return data 
        return data
    
    @api.model
    def save_employee_exit_data(self, data):
        # cr = self._cr
        if 'id' in data and data['id']:
            self.env['employee.exit.data'].browse(data['id']).write(data)
            record_id = data['id']
        else:
            data['employee_id'] = self.env['employee.profile'].search([('user_id', '=', self.env.user.id)]).id
            exitObj = self.env['employee.exit.data'].create(data)
            record_id = exitObj.id
        return record_id
    
    @api.model
    def submit_employee_exit_data(self, data):
        # cr = self._cr
        data['status'] = 'Submitted'
        data['submitted_datetime'] = datetime.datetime.utcnow()
        if 'id' in data and data['id']:
            self.env['employee.exit.data'].browse(data['id']).write(data)
            record_id = data['id']
        else:
            data['employee_id'] = self.env['employee.profile'].search([('user_id', '=', self.env.user.id)]).id
            # data['employee_manager_id'] = self.env['employee.profile'].search([('user_id', '=', self.env.user.id)]).manager_id.id
            exitObj = self.env['employee.exit.data'].create(data)
            record_id = exitObj.id
            self.send_exit_submission_email(record_id)
        return record_id
    
    @api.model
    def send_exit_submission_email(self, leaveId):
        cr = self.env.cr
        # context = dict(self.env.context)
        dataObj = {}
        adminEmailObj = False
        admin_email_list = EmailConfig.getAdminEmail(self, cr)
        leaveObj = self.env['employee.exit.data'].browse(leaveId)
        mail_corres_obj = self.env['employee.mail.correspondence']
        # mail_server_result = EmailConfig.get_server_config(self, cr)
        dataObj.update({'empObj': leaveObj.employee_id, 'leaveObj': leaveObj})
        # Email To Admins
        employee_initiation_template = self.env['email.template'].search_read([('name', '=', 'Exit Submission')], ['email_subject', 'email_body'])
        if employee_initiation_template and employee_initiation_template[0]:
            email_body = employee_initiation_template[0]['email_body']
            email_subject = employee_initiation_template[0]['email_subject']
        else:
            logging.error('Configure Email Template name as - "Exit Submission"')
            email_body = ''
            email_subject = ''
        if email_body:
            email_body = mail_corres_obj.getEmailDataParsed(email_body or '', dataObj, 'Exit Submission')
            email_subject = mail_corres_obj.getEmailDataParsed(email_subject or '', dataObj, 'Exit Submission')
            adminEmailObj = mail_corres_obj.send_automated_email(email_subject, email_body, admin_email_list, '', leaveObj.employee_id)
        if adminEmailObj:
            adminEmailObj.send()
        return True
    
    @api.model
    def execute_tree_view(self, query, queryCondition, queryOrder):
        """
        """
        cr = self.env.cr
        # result = {}
        cr.execute('''select count(*) from ('''+query+queryCondition+''')main''')
        count = cr.fetchone()
        cr.execute(query+queryCondition+queryOrder) 
        data = cr.fetchall()
        result = {'count': count and count[0],
                  'data': data
                  }
        return result
    
    @api.model
    def delete_employee_exit_data(self, data):
        # cr = self._cr
        record_id = int(data['record_id'])
        exitObj = self.env['employee.exit.data'].browse(record_id)
        if exitObj.status != 'Initiated':
            return False
        exitObj.unlink()
        return True
    
    def read(self, fields=None, offset=0, limit=0, load='_classic_read'):
        # ids=self.ids
        # cr=self.env.cr
        # context = self.env.context
        result = super(employee_exit_data, self).read(fields=fields, load=load)
        return result

    @api.model
    def check_employee_record_access(self, empExitId):
        try:
            self.env['employee.exit.data'].browse(empExitId).check_access_rule('read')
            return True
        except Exception as e:
            return False
